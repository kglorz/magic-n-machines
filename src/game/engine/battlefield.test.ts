import assert from 'node:assert/strict';
import test from 'node:test';
import { computeBoardLayout } from '../components/battlefieldLayout';
import { getSpriteFrame } from '../components/unitSprites';
import { CLASS_BALANCE, COMBAT_RULES_VERSION, getDefaultPSOProfile, getUnitStatsForTier, UNIT_CLASS_IDS } from './classes';
import { autoFillFormation, getInvestedValor, validateFormation, YEAR_SCHEDULE } from './economy';
import { crossoverFormations, mutateFormation, repairFormation, runGeneticAlgorithm } from './ga';
import {
  ARENA_CANVAS_H, ARENA_CANVAS_W, arenaPixelToGameAxial, gameAxialToArenaPixel,
} from '../../engine/hexArenaBoard';
import {
  axialToOffset, axialToPixel, BATTLEFIELD_CONFIG, defaultFacingDir, deploymentDepth, deploymentHex,
  getAllHexes, getFlowerCluster, getTeamHexes, getVolleyArrowHexes, getZoneForHex, hexDistance, hexKey,
  hexNeighbors, isHexInTeamZone, isNeutralHex, isValidHex, offsetToAxial, pixelToAxial,
} from './hex';
import { createInitialCampaignState, exportSaveJson, getDefaultSettings, importSaveJson, migrateCampaignState } from './persistence';
import { SeededRNG } from './rng';
import { runBattleSimulation, selectOpeningTarget, type SimulationOptions } from './simulator';
import type { CampaignState, PlacedUnit, Team, Tier, UnitClassId, YearLog } from './types';
import './simulator.vanish.test';
import './simulator.archer.test';
import './auditRegression.test';
import { canReplayBattle } from '../components/battlePlayback';

function placed(id: string, classId: UnitClassId, tier: Tier, col: number, row: number): PlacedUnit {
  return { id, classId, tier, ...offsetToAxial(col, row) };
}

function fight(playerFormation: PlacedUnit[], aiFormation: PlacedUnit[], experiment?: SimulationOptions['assassinExperiment']) {
  return runBattleSimulation({ playerFormation, aiFormation, seed: 1559, isOverclock: false, recordSnapshots: true,
    recordLogs: true, assassinExperiment: experiment });
}

test('the 70 cells partition into 21/28/21 deployment and neutral zones and retain symmetric hex adjacency', () => {
  const cells = getAllHexes();
  assert.equal(cells.length, 70);
  assert.equal(new Set(cells.map((cell) => hexKey(cell.q, cell.r))).size, 70);
  assert.equal(cells.filter((cell) => isNeutralHex(cell.q, cell.r)).length, 28);
  for (const team of ['player', 'ai'] as const) assert.equal(getTeamHexes(team).length, 21);
  for (const cell of cells) {
    const { col, row } = axialToOffset(cell.q, cell.r);
    assert.deepEqual(offsetToAxial(col, row), cell);
    assert.equal(getZoneForHex(cell.q, cell.r), col <= 2 ? 'player' : col >= 7 ? 'ai' : null);
    for (const neighbor of hexNeighbors(cell.q, cell.r)) {
      assert.equal(hexDistance(cell, neighbor), 1);
      assert.ok(hexNeighbors(neighbor.q, neighbor.r).some((back) => back.q === cell.q && back.r === cell.r));
    }
  }
  const center = offsetToAxial(4, 3);
  assert.equal(hexNeighbors(center.q, center.r).length, 6);
  assert.equal(hexDistance(deploymentHex('player', 0, 3), deploymentHex('ai', 0, 3)), 5);
  assert.equal(isValidHex(0.5, 1), false);
  assert.equal(isValidHex(0, 7), false);
});

test('deployment applies only to preparation and enforces space, Valor and occupancy', () => {
  const player = placed('p', 'knight', 1, 2, 3);
  const enemy = placed('a', 'knight', 1, 7, 3);
  const neutral = placed('n', 'knight', 3, 3, 3);
  assert.deepEqual(validateFormation([player], 'player', 1, 0), []);
  assert.deepEqual(validateFormation([enemy], 'ai', 1, 0), []);
  const issues = validateFormation([enemy, neutral, { ...enemy, id: 'duplicate' }], 'player', 1, 0);
  assert.deepEqual(issues.map((issue) => issue.code), ['OVER_SPACE', 'OVER_VALOR', 'INVALID_ZONE', 'SHARED_HEX']);
  assert.throws(() => fight([placed('offboard', 'knight', 1, 10, 0)], [enemy]), /outside the battlefield/);
  assert.throws(() => fight([player], [{ ...player, id: 'duplicate' }]), /occupy hex/);
  assert.ok(validateFormation([neutral], 'ai', 1, 5).some((issue) => issue.code === 'INVALID_ZONE'));
  const lastNeutral = offsetToAxial(6, 3);
  assert.equal(isNeutralHex(lastNeutral.q, lastNeutral.r), true);
});

test('auto-fill keeps campaign progression legal on either deployment side', () => {
  assert.deepEqual(YEAR_SCHEDULE.map((year) => year.spaceCap), [3, 4, 5, 6, 7]);
  for (const year of YEAR_SCHEDULE) {
    for (const team of ['player', 'ai'] as const) {
      const units = autoFillFormation(year.spaceCap, year.lossValorTotal, team);
      assert.equal(units.length, year.spaceCap);
      assert.deepEqual(validateFormation(units, team, year.spaceCap, year.lossValorTotal), []);
    }
  }
});

test('combat crosses the neutral zone and enters enemy deployment without overlapping hexes', () => {
  const result = fight([placed('p', 'knight', 3, 2, 3)], [placed('a', 'archer', 1, 8, 3)]);
  const path = result.snapshots!.map((snapshot) => snapshot.units.find((unit) => unit.id === 'p')!);
  assert.ok(path.some((unit) => unit.alive && isNeutralHex(unit.q, unit.r)));
  assert.ok(path.some((unit) => unit.alive && isHexInTeamZone(unit.q, unit.r, 'ai')));
  assert.ok(path.at(-1)!.attackCount > 0);
  for (const snapshot of result.snapshots!) {
    const living = snapshot.units.filter((unit) => unit.alive);
    assert.equal(new Set(living.map((unit) => hexKey(unit.q, unit.r))).size, living.length);
    assert.ok(living.every((unit) => isValidHex(unit.q, unit.r)));
  }
});

test('ranged units enter basic range across the wider neutral zone and can keep attacking while kiting', () => {
  const result = fight([placed('p', 'archer', 1, 2, 3)], [placed('a', 'knight', 3, 7, 3)]);
  const at = (tick: number) => result.snapshots![tick].units.find((unit) => unit.id === 'p')!;
  assert.equal(at(1).attackCount, 0);
  assert.equal(at(2).attackCount, 1);
  assert.equal(hexDistance(at(2), result.snapshots![2].units.find((unit) => unit.id === "a")!), 4);
  assert.ok(result.finalUnits.find((unit) => unit.id === 'p')!.attackCount > 2);
});

test('targeting falls back to reachable enemies when a corner backliner is completely screened', () => {
  const player = [placed('p', 'assassin', 2, 2, 6)];
  const ai = [
    placed('archer', 'archer', 1, 9, 6),
    placed('guard1', 'knight', 3, 8, 6),
    placed('guard2', 'knight', 3, 8, 5),
    placed('guard3', 'knight', 3, 9, 5),
  ];
  const weights = getDefaultPSOProfile();
  const opening = selectOpeningTarget('p', player, ai, weights, weights);
  assert.ok(opening && opening.id.startsWith('guard'));
  assert.equal(fight(player, ai).snapshots?.[1].units.find((unit) => unit.id === 'p')?.targetId, opening.id);
});

test('area masks clip at edges and piercing projectiles cross all three zones', () => {
  const center = offsetToAxial(4, 3);
  assert.equal(getFlowerCluster(center).length, 7);
  const corners = [offsetToAxial(0, 0), offsetToAxial(9, 0), offsetToAxial(0, 6), offsetToAxial(9, 6)];
  for (const corner of corners) {
    const area = getFlowerCluster(corner);
    assert.equal(area.length, 1 + hexNeighbors(corner.q, corner.r).length);
    assert.ok(area.length < 7);
    assert.ok(area.every((cell) => isValidHex(cell.q, cell.r)));
    for (let dir = 0; dir < 6; dir++) {
      const rays = getVolleyArrowHexes(corner, dir, undefined, 5);
      assert.ok(rays.flat().every((cell) => isValidHex(cell.q, cell.r) && hexDistance(corner, cell) > 0));
    }
  }
  const from = offsetToAxial(2, 3);
  const end = offsetToAxial(8, 3);
  const middleRay = getVolleyArrowHexes(from, 0, end, 3)[1];
  assert.equal(middleRay.length, 6);
  assert.deepEqual(getVolleyArrowHexes(from, 0, offsetToAxial(10, 3), 3), []);
  for (const zone of [null, 'ai'] as const) {
    assert.ok(middleRay.some((cell) => getZoneForHex(cell.q, cell.r) === zone));
  }
});

test('mixed supers keep all recorded positions inside the battlefield', () => {
  const player = UNIT_CLASS_IDS.map((classId, index) => placed(`p${index}`, classId, 3, 2, [3, 2, 6, 5, 0][index]));
  const ai = UNIT_CLASS_IDS.map((classId, index) => placed(`a${index}`, classId, 3, 7, [0, 2, 1, 6, 5][index]));
  const observed = new Set<string>();
  const cloneFactions = new Set<Team>();
  const cloneZones = new Set<Team | null>();
  // Seed 3 includes the player clone crossing into the opposing deployment zone.
  for (const seed of [1, 2, 3, 6, 14, 17, 61]) {
    const result = runBattleSimulation({
      playerFormation: player, aiFormation: ai, seed, isOverclock: seed === 2, recordSnapshots: true,
    });
    for (const snapshot of result.snapshots!) {
      assert.ok(snapshot.units.every((unit) => isValidHex(unit.q, unit.r)));
      for (const effect of snapshot.effects) {
        observed.add(effect.type);
        if (effect.type === 'retaliation_cancel') {
          // Cancelled shards can be between cells when the attacker falls.
          const point = axialToPixel(effect.q, effect.r, 1, 0, 0);
          assert.ok(pixelToAxial(point.x, point.y, 1, 0, 0), `shard at ${effect.q},${effect.r}`);
        } else {
          assert.ok(isValidHex(effect.q, effect.r), `${effect.type} at ${effect.q},${effect.r}`);
        }
        if (effect.targetQ !== undefined && effect.targetR !== undefined) {
          assert.ok(isValidHex(effect.targetQ, effect.targetR));
        }
        const cast = effect.shadowSlash;
        if (!cast) continue;
        assert.ok(cast.timestampMs <= CLASS_BALANCE.maxBattleSec * 1000);
        const assassin = snapshot.units.find((unit) => unit.id === cast.assassinId);
        assert.equal(effect.team, assassin?.team);
        cloneFactions.add(effect.team);
        for (const clone of cast.clones) {
          assert.ok(isValidHex(clone.landingHex.q, clone.landingHex.r));
          assert.equal(hexDistance(clone.landingHex, clone.targetHex), 1);
          assert.equal(hexDistance(cast.origin, clone.targetHex), clone.targetDistance);
          assert.ok(clone.targetDistance <= 5);
          cloneZones.add(getZoneForHex(clone.landingHex.q, clone.landingHex.r));
        }
      }
    }
  }
  for (const type of ['shadow_slash', 'barbarian_cleave', 'cone_rays', 'flower_aoe']) {
    assert.ok(observed.has(type), `expected at least one ${type} effect`);
  }
  assert.deepEqual(cloneFactions, new Set(['player', 'ai']));
  assert.deepEqual(cloneZones, new Set(['player', null, 'ai']));
});

test('promotion stats match the codex on the new board', () => {
  const expected = [
    { hpAtkDef: [[227, 11, 7], [250, 12, 8], [300, 15, 9]], combat: [0.8, 2, 1, 0.05, 5] },
    { hpAtkDef: [[180, 14, 4], [198, 15, 4], [238, 18, 5]], combat: [1, 2, 1, 0.15, 6] },
    { hpAtkDef: [[120, 15, 2], [132, 17, 2], [158, 20, 3]], combat: [1.5, 2, 1, 0.20, 5] },
    { hpAtkDef: [[114, 11, 2], [125, 12, 2], [150, 15, 3]], combat: [1.3, 1, 4, 0.20, 6] },
    { hpAtkDef: [[126, 14, 2], [139, 15, 2], [166, 18, 3]], combat: [0.9, 1, 3, 0.10, 6] },
  ];
  for (const [index, classId] of UNIT_CLASS_IDS.entries()) {
    for (const tier of [1, 2, 3] as const) {
      const stats = getUnitStatsForTier(classId, tier);
      assert.deepEqual([stats.hp, stats.atk, stats.def], expected[index].hpAtkDef[tier - 1]);
      assert.deepEqual([stats.atkSpeed, stats.moveSpeed, stats.range, stats.critRate, stats.energyCost], expected[index].combat);
    }
  }
});

test('Assassin experiments are isolated and baseline remains the default', () => {
  const player = [placed('p', 'assassin', 2, 2, 3), placed('p2', 'barbarian', 1, 2, 2)];
  const ai = [placed('a', 'knight', 3, 7, 3)];
  const base = fight(player, ai);
  const stealth = fight(player, ai, 'opening-stealth');
  const reach = fight(player, ai, 'teleport-reach');
  const mobility = fight(player, ai, 'opening-mobility');
  const assassin = (result: typeof base, tick: number) => result.snapshots![tick].units.find((unit) => unit.id === 'p')!;
  assert.equal(assassin(base, 0).initialVanishTicks, 50);
  assert.equal(assassin(stealth, 0).initialVanishTicks, 70);
  assert.equal(assassin(reach, 0).initialVanishTicks, 50);
  assert.equal(assassin(mobility, 0).initialVanishTicks, 50);
  assert.ok(assassin(mobility, 2).moveCooldownTicks < assassin(base, 2).moveCooldownTicks);
  assert.equal(assassin(mobility, 2).energy, 0);
  assert.deepEqual(fight(player, ai), base);
});

test('GA repair reserves legal cells first and caps formations at 21 units', () => {
  const anchor = placed('anchor', 'mage', 2, 7, 0);
  const bad = placed('invalid', 'assassin', 2, 4, 0);
  const duplicate = { ...anchor, id: 'duplicate', classId: 'knight' as const };
  const repair = () => repairFormation([bad, anchor, duplicate], 30, 6, new SeededRNG(33));
  const repaired = repair();
  assert.equal(repaired.length, 21);
  assert.deepEqual(repair(), repaired);
  assert.ok(repaired.some((unit) => unit.q === anchor.q && unit.r === anchor.r && unit.classId === anchor.classId));
  assert.deepEqual(validateFormation(repaired, 'ai', 21, 6), []);
});

test('GA crossover and mutation keep seeded deployments legal under multiple budgets', () => {
  for (const size of [3, 5, 7, 21]) {
    const a = autoFillFormation(Math.min(size, 7), 8, 'ai');
    const b = repairFormation([], size, 8, new SeededRNG(91));
    for (let seed = 0; seed < 24; seed++) {
      const rng = new SeededRNG(seed);
      const child = crossoverFormations(a, b, size, 8, rng);
      const mutant = mutateFormation(child, size, 8, rng);
      assert.deepEqual(validateFormation(child, 'ai', size, 8), []);
      assert.deepEqual(validateFormation(mutant, 'ai', size, 8), []);
    }
  }
});

function legacyCampaign() {
  const state = createInitialCampaignState(true);
  const front = placed('front', 'knight', 1, 1, 2);
  const back = placed('back', 'archer', 2, 1, 0);
  state.playerFormation = [front, { ...front, id: 'collision', classId: 'barbarian' }, back];
  state.aiFormation = [placed('bot', 'mage', 2, 1, 7)];
  state.playerValorEarned = 2;
  state.year = 3;
  state.playerWins = 1;
  state.phase = 'BATTLE';
  const log: YearLog = {
    epoch: 1, year: 2, playerFormation: state.playerFormation, aiFormation: state.aiFormation,
    playerWeights: state.playerWeights, aiWeights: state.aiWeights, winner: 'player', seed: 123,
    durationMs: 9000, playerRemainingHpPct: 0.5, aiRemainingHpPct: 0, playerSurvivors: 2, aiSurvivors: 0,
    rulesVersion: COMBAT_RULES_VERSION,
  };
  state.trainingHistory = [log, { ...log, playerFormation: [placed('bad', 'assassin', 1, 1, 3)] }];
  return { ...state, battlefieldVersion: 1 };
}

test('save migration preserves deployment depth, Valor, profiles and original historical outcomes', () => {
  const legacy = legacyCampaign();
  const result = migrateCampaignState(legacy);
  assert.ok(result);
  assert.equal(result.battlefieldVersion, BATTLEFIELD_CONFIG.version);
  assert.equal(result.phase, 'PLAN');
  assert.equal(result.playerWins, 1);
  assert.equal(result.playerValorEarned, 2);
  assert.equal(result.lastPsoStats, null);
  assert.deepEqual(result.playerWeights, legacy.playerWeights);
  assert.deepEqual(validateFormation(result.playerFormation, 'player', 5, 2), []);
  assert.equal(getInvestedValor(result.playerFormation), getInvestedValor(legacy.playerFormation));
  assert.deepEqual(result.playerFormation.map((unit) => deploymentDepth('player', unit)), [0, 0, 2]);
  assert.equal(result.playerFormation[0].r, 1);
  assert.equal(result.playerFormation[2].r, 1);
  assert.equal(deploymentDepth('ai', result.aiFormation[0]), 2);
  const [row, incompatible] = result.trainingHistory;
  assert.equal(row.formationBattlefieldVersion, BATTLEFIELD_CONFIG.version);
  assert.equal(row.battlefieldVersion, 1);
  assert.equal(row.winner, 'player');
  assert.equal(row.durationMs, 9000);
  assert.deepEqual(row.originalDeployment?.playerFormation, legacy.playerFormation);
  assert.equal(incompatible.formationBattlefieldVersion, undefined);
  assert.deepEqual(incompatible.playerFormation, legacy.trainingHistory[1].playerFormation);
  assert.deepEqual(importSaveJson(exportSaveJson(result, getDefaultSettings()))?.campaign, result);
  const unversioned = { ...legacy, battlefieldVersion: undefined };
  assert.deepEqual(importSaveJson(JSON.stringify({ version: 1, campaign: unversioned }))?.campaign, result);
});

test('a deployment that exceeds capacity is archived intact and the player returns to planning', () => {
  const old = legacyCampaign();
  old.playerFormation = Array.from({ length: 22 }, (_, i) => placed(`old-${i}`, 'knight', 1, i % 7, 0));
  const migrated = migrateCampaignState(old);
  assert.ok(migrated);
  assert.equal(migrated.phase, 'PLAN');
  assert.equal(migrated.playerFormation.length, 0);
  assert.deepEqual(migrated.incompatibleDeployments?.formations.playerFormation, old.playerFormation);
  assert.equal(migrateCampaignState({ ...old, battlefieldVersion: 100 }), null);
});

test('7×10 v3 saves preserve Machine deployment on cols 7..9 and 7×9 v4 saves shift Machine deployment east to 7×10', () => {
  const playerFormation = [placed('p0', 'knight', 2, 2, 1), placed('p1', 'archer', 3, 0, 4)];
  const aiFormationV3 = [placed('a0', 'knight', 1, 7, 1), placed('a1', 'archer', 3, 9, 4)];
  const aiFormationV4 = [placed('a0', 'knight', 1, 6, 1), placed('a1', 'archer', 3, 8, 4)];
  const oldResult = fight(playerFormation, aiFormationV3);
  const lastBattleResult = {
    ...oldResult,
    battlefieldVersion: 3,
    rulesVersion: 4,
    finalUnits: oldResult.finalUnits.map((unit) => ({ ...unit, overdriveTicks: 25 })),
  };
  const initial = createInitialCampaignState();
  const logV3: YearLog = {
    ...lastBattleResult,
    epoch: 1, year: 2, playerFormation, aiFormation: aiFormationV3,
    playerWeights: initial.playerWeights, aiWeights: initial.aiWeights,
    formationBattlefieldVersion: 3,
  };
  const next = migrateCampaignState({
    ...initial, battlefieldVersion: 3, rulesVersion: 4, phase: 'RESULT',
    playerFormation, lastYearPlayerFormation: playerFormation, aiFormation: aiFormationV3, lastKnownAiFormation: aiFormationV3,
    lastBattleResult, trainingHistory: [logV3], currentEpochLogs: [logV3],
    balanceStats: { ...initial.balanceStats, totalAiCandidatesEvaluated: 12 },
  })!;
  assert.equal(next.rulesVersion, COMBAT_RULES_VERSION);
  assert.equal(next.battlefieldVersion, BATTLEFIELD_CONFIG.version);
  assert.equal(next.balanceStats.totalAiCandidatesEvaluated, 0);
  assert.deepEqual(next.playerFormation, playerFormation);
  assert.deepEqual(next.lastYearPlayerFormation, playerFormation);
  assert.deepEqual(next.aiFormation, aiFormationV3);
  assert.deepEqual(next.lastKnownAiFormation, aiFormationV3);
  for (const archived of [...next.trainingHistory, ...next.currentEpochLogs]) {
    assert.equal(archived.battlefieldVersion, 3);
    assert.equal(archived.rulesVersion, 4);
    assert.equal(archived.formationBattlefieldVersion, BATTLEFIELD_CONFIG.version);
    assert.deepEqual(archived.originalDeployment, { playerFormation, aiFormation: aiFormationV3 });
    assert.deepEqual(archived.aiFormation, aiFormationV3);
    assert.equal(canReplayBattle(archived), false);
  }
  assert.equal(canReplayBattle(lastBattleResult), false);
  assert.equal(canReplayBattle(oldResult), true);
  assert.equal(next.lastBattleResult?.snapshots, undefined);
  assert.deepEqual(next.lastBattleResult?.finalUnits, oldResult.finalUnits);
  assert.deepEqual(migrateCampaignState(next), next);

  const migratedV4 = migrateCampaignState({
    ...initial, battlefieldVersion: 4, rulesVersion: COMBAT_RULES_VERSION, phase: 'PLAN',
    playerFormation, lastYearPlayerFormation: playerFormation, aiFormation: aiFormationV4, lastKnownAiFormation: aiFormationV4,
  })!;
  assert.equal(migratedV4.battlefieldVersion, BATTLEFIELD_CONFIG.version);
  assert.deepEqual(migratedV4.playerFormation, playerFormation);
  assert.deepEqual(migratedV4.aiFormation, aiFormationV3);
  assert.deepEqual(migratedV4.lastKnownAiFormation, aiFormationV3);
});

test('migrated historical formations contribute a fresh GA evaluation', (context) => {
  context.mock.method(performance, 'now', () => 0);
  const state = migrateCampaignState(legacyCampaign())!;
  const options = {
    epoch: 1, year: 3, spaceCap: 5, valorCap: 4, difficulty: 'easy' as const,
    currentEpochLogs: [], aiWeights: getDefaultPSOProfile(), seed: 720,
  };
  const fresh = runGeneticAlgorithm({ ...options, trainingHistory: [] });
  const adapted = runGeneticAlgorithm({ ...options, trainingHistory: state.trainingHistory });
  assert.deepEqual(validateFormation(adapted.formation, 'ai', 5, 4), []);
  assert.equal(adapted.generationsRun, fresh.generationsRun);
  assert.notDeepEqual(adapted.fitnessHistory, fresh.fitnessHistory);
});

test('hex centers round-trip through Hex Arena & responsive coordinates and sprite facings use the eight-row atlas', () => {
  for (const cell of getAllHexes()) {
    const arenaPx = gameAxialToArenaPixel(cell.q, cell.r);
    assert.ok(arenaPx.x >= 0 && arenaPx.x <= ARENA_CANVAS_W);
    assert.ok(arenaPx.y >= 0 && arenaPx.y <= ARENA_CANVAS_H);
    assert.deepEqual(arenaPixelToGameAxial(arenaPx.x, arenaPx.y), cell);
  }
  for (const [width, height] of [[320, 240], [390, 600], [910, 500], [190, 120]]) {
    const { radius, originX, originY } = computeBoardLayout(width, height);
    for (const cell of getAllHexes()) {
      const p = axialToPixel(cell.q, cell.r, radius, originX, originY);
      assert.ok(p.x - radius * Math.sqrt(3) / 2 >= 0 && p.x + radius * Math.sqrt(3) / 2 <= width);
      assert.ok(p.y - radius >= 0 && p.y + radius <= height);
      assert.deepEqual(pixelToAxial(p.x, p.y, radius, originX, originY), cell);
    }
  }
  const teams: Team[] = ['player', 'ai'];
  assert.deepEqual(teams.map((team) => getSpriteFrame(defaultFacingDir(team), 0).row), [2, 6]);
  assert.deepEqual(Array.from({ length: 6 }, (_, facing) => getSpriteFrame(facing, 6.5)), [
    { row: 2, column: 6 }, { row: 1, column: 6 }, { row: 7, column: 6 },
    { row: 6, column: 6 }, { row: 5, column: 6 }, { row: 3, column: 6 },
  ]);
});
