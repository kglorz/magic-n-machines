import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SYNERGY_ORDER,
  advanceSynergyTrack,
  createInitialSynergyTrack,
  getOrderedSynergies,
} from './synergyOrder';
import { computeTeamSynergyRanks, getSynergyProgress, SYNERGY_ELIGIBLE_CLASSES, type SynergyTag } from './classes';
import type { PlacedUnit, UnitClassId } from './types';

function unit(id: string, classId: UnitClassId, q = 0, r = 0): PlacedUnit {
  return { id, classId, tier: 1, q, r };
}

test('synergy column defaults to studio order when inactive', () => {
  const ranks = computeTeamSynergyRanks([]);
  const track = advanceSynergyTrack(createInitialSynergyTrack(), ranks);
  assert.deepEqual(getOrderedSynergies(ranks, track), [...DEFAULT_SYNERGY_ORDER]);
});

test('duplicates contribute but Rank 3 requires both eligible classes', () => {
  for (const tag of Object.keys(SYNERGY_ELIGIBLE_CLASSES) as SynergyTag[]) {
    const [first, second] = SYNERGY_ELIGIBLE_CLASSES[tag];
    assert.equal(SYNERGY_ELIGIBLE_CLASSES[tag].length, 2);
    const roster = [unit('a', first), unit('b', first), unit('c', first), unit('d', first)];
    assert.equal(computeTeamSynergyRanks(roster.slice(0, 1))[tag], undefined);
    assert.equal(computeTeamSynergyRanks(roster.slice(0, 2))[tag], 2);
    assert.deepEqual(getSynergyProgress(roster, tag), { count: 4, rank: 2, missingClass: second });
    assert.equal(computeTeamSynergyRanks([roster[0], unit('complement', second)])[tag], 2);
    assert.equal(computeTeamSynergyRanks([...roster.slice(0, 2), unit('complement', second)])[tag], 3);
  }
});

test('activated synergies push to top, lvl 2 rises above lvl 1, and earlier formed wins ties within same level', () => {
  let track = createInitialSynergyTrack();

  // Step 1: Knight + Barbarian -> Vanguard Lv1 (first formed Lv1)
  let formation: PlacedUnit[] = [unit('k1', 'knight'), unit('b1', 'barbarian')];
  let ranks = computeTeamSynergyRanks(formation);
  track = advanceSynergyTrack(track, ranks);
  assert.deepEqual(getOrderedSynergies(ranks, track), [
    'vanguard',
    'skirmisher',
    'precision',
    'artillery',
    'dominion',
  ]);

  // Step 2: Add Archer + Mage -> Artillery Lv1 & Dominion Lv1 form after Vanguard Lv1
  // Vanguard formed first, so Vanguard stays above Artillery and Dominion
  formation = [...formation, unit('a1', 'archer'), unit('m1', 'mage')];
  ranks = computeTeamSynergyRanks(formation);
  track = advanceSynergyTrack(track, ranks);
  assert.deepEqual(getOrderedSynergies(ranks, track), [
    'vanguard',
    'artillery',
    'dominion',
    'skirmisher',
    'precision',
  ]);

  // Step 3: Add another Archer -> Precision Lv1 & Artillery Lv2!
  // Artillery Lv2 rises to top; Vanguard remains top among Lv1 (formed before Dominion & Precision)
  formation = [...formation, unit('a2', 'archer')];
  ranks = computeTeamSynergyRanks(formation);
  track = advanceSynergyTrack(track, ranks);
  assert.deepEqual(getOrderedSynergies(ranks, track), [
    'artillery',
    'vanguard',
    'dominion',
    'precision',
    'skirmisher',
  ]);

  // Step 4: Add another Knight -> Vanguard Lv2 & Dominion Lv2!
  // Artillery formed Lv2 first, so within Lv2 it remains above Vanguard and Dominion
  formation = [...formation, unit('k2', 'knight')];
  ranks = computeTeamSynergyRanks(formation);
  track = advanceSynergyTrack(track, ranks);
  assert.deepEqual(getOrderedSynergies(ranks, track), [
    'artillery',
    'vanguard',
    'dominion',
    'precision',
    'skirmisher',
  ]);

  // Step 5: Remove all units -> resets back to default display order
  ranks = computeTeamSynergyRanks([]);
  track = advanceSynergyTrack(track, ranks);
  assert.deepEqual(getOrderedSynergies(ranks, track), [...DEFAULT_SYNERGY_ORDER]);
});
