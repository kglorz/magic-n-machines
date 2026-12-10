import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SYNERGY_ORDER,
  advanceSynergyTrack,
  computeSynergyCounts,
  createInitialSynergyTrack,
  getOrderedSynergies,
} from './synergyOrder';
import type { PlacedUnit, UnitClassId } from './types';

function unit(id: string, classId: UnitClassId, q = 0, r = 0): PlacedUnit {
  return { id, classId, tier: 1, q, r };
}

test('synergy column defaults to studio order when inactive', () => {
  const counts = computeSynergyCounts([]);
  const track = advanceSynergyTrack(createInitialSynergyTrack(), counts);
  assert.deepEqual(getOrderedSynergies(counts, track), [...DEFAULT_SYNERGY_ORDER]);
});

test('activated synergies push to top, lvl 2 rises above lvl 1, and earlier formed wins ties within same level', () => {
  let track = createInitialSynergyTrack();

  // Step 1: Knight + Barbarian -> Vanguard Lv1 (first formed Lv1)
  let formation: PlacedUnit[] = [unit('k1', 'knight'), unit('b1', 'barbarian')];
  let counts = computeSynergyCounts(formation);
  track = advanceSynergyTrack(track, counts);
  assert.deepEqual(getOrderedSynergies(counts, track), [
    'vanguard',
    'skirmisher',
    'precision',
    'artillery',
    'dominion',
  ]);

  // Step 2: Add Archer + Mage -> Artillery Lv1 & Dominion Lv1 form after Vanguard Lv1
  // Vanguard formed first, so Vanguard stays above Artillery and Dominion
  formation = [...formation, unit('a1', 'archer'), unit('m1', 'mage')];
  counts = computeSynergyCounts(formation);
  track = advanceSynergyTrack(track, counts);
  assert.deepEqual(getOrderedSynergies(counts, track), [
    'vanguard',
    'artillery',
    'dominion',
    'skirmisher',
    'precision',
  ]);

  // Step 3: Add another Archer -> Precision Lv1 & Artillery Lv2!
  // Artillery Lv2 rises to top; Vanguard remains top among Lv1 (formed before Dominion & Precision)
  formation = [...formation, unit('a2', 'archer')];
  counts = computeSynergyCounts(formation);
  track = advanceSynergyTrack(track, counts);
  assert.deepEqual(getOrderedSynergies(counts, track), [
    'artillery',
    'vanguard',
    'dominion',
    'precision',
    'skirmisher',
  ]);

  // Step 4: Add another Knight -> Vanguard Lv2 & Dominion Lv2!
  // Artillery formed Lv2 first, so within Lv2 it remains above Vanguard and Dominion
  formation = [...formation, unit('k2', 'knight')];
  counts = computeSynergyCounts(formation);
  track = advanceSynergyTrack(track, counts);
  assert.deepEqual(getOrderedSynergies(counts, track), [
    'artillery',
    'vanguard',
    'dominion',
    'precision',
    'skirmisher',
  ]);

  // Step 5: Remove all units -> resets back to default display order
  counts = computeSynergyCounts([]);
  track = advanceSynergyTrack(track, counts);
  assert.deepEqual(getOrderedSynergies(counts, track), [...DEFAULT_SYNERGY_ORDER]);
});
