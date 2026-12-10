import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultPSOProfile } from './classes';
import {
  getArenaLayoutForFaction,
  getClassNameForSide,
  getFactionBannerLabel,
  getFactionCurrencyLabel,
  getFactionForceLabel,
  getFactionResourceLabel,
  getTierNameForSide,
  resolveTeamAssetFaction,
  resolveTeamClassSide,
} from './factions';
import { deploymentHex } from './hex';
import { computeBattleMvp } from './mvp';
import {
  MACHINE_UNLOCK_REQUIRED_EPOCH,
  SAVE_SLOT_IDS,
  clearSaveSlot,
  createInitialCampaignState,
  getCampaignClearedEpoch,
  hasClearedEpoch3,
  loadSaveSlots,
  saveCampaignState,
  saveCampaignToSlot,
} from './persistence';
import { runBattleSimulation } from './simulator';
import type { CampaignState, PlacedUnit, Team, UnitClassId } from './types';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function installMockLocalStorage() {
  const previous = (globalThis as { localStorage?: Storage }).localStorage;
  const mock = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: mock,
    configurable: true,
    writable: true,
  });
  return {
    storage: mock,
    restore() {
      if (previous === undefined) {
        delete (globalThis as { localStorage?: Storage }).localStorage;
      } else {
        Object.defineProperty(globalThis, 'localStorage', {
          value: previous,
          configurable: true,
          writable: true,
        });
      }
    },
  };
}

function makePlaced(
  id: string,
  team: Team,
  classId: UnitClassId,
  depth: 0 | 1 | 2,
  row: number,
  tier: 1 | 2 | 3 = 1
): PlacedUnit {
  const hex = deploymentHex(team, depth, row);
  return { id, classId, tier, q: hex.q, r: hex.r };
}

test('three save slots start empty & keep Magic/Machine progress strictly isolated per slot', () => {
  const env = installMockLocalStorage();
  try {
    assert.deepEqual(SAVE_SLOT_IDS, [1, 2, 3]);
    const initial = loadSaveSlots();
    for (const id of SAVE_SLOT_IDS) {
      assert.equal(initial[id].slotId, id);
      assert.equal(initial[id].machineUnlocked, false);
      assert.equal(initial[id].highestEpochCleared, 0);
      assert.equal(initial[id].magic, null);
      assert.equal(initial[id].machine, null);
    }

    const slot1Magic: CampaignState = {
      ...createInitialCampaignState(true, 'magic', 1),
      epoch: 2,
      year: 3,
      playerWins: 1,
      aiWins: 1,
    };
    const slot2Magic: CampaignState = {
      ...createInitialCampaignState(true, 'magic', 2),
      epoch: 4,
      year: 1,
      playerWins: 0,
      aiWins: 0,
    };
    const slot2Machine: CampaignState = {
      ...createInitialCampaignState(true, 'machine', 2),
      epoch: 1,
      year: 2,
      playerWins: 1,
      aiWins: 0,
    };

    saveCampaignToSlot(1, slot1Magic);
    saveCampaignToSlot(2, slot2Magic);
    saveCampaignToSlot(2, slot2Machine);

    const loaded = loadSaveSlots();
    assert.equal(loaded[1].magic?.epoch, 2);
    assert.equal(loaded[1].magic?.year, 3);
    assert.equal(loaded[1].highestEpochCleared, 1);
    assert.equal(loaded[1].machineUnlocked, false);

    assert.equal(loaded[2].magic?.epoch, 4);
    assert.equal(loaded[2].machine?.epoch, 1);
    assert.equal(loaded[2].machine?.year, 2);
    assert.equal(loaded[2].highestEpochCleared, 3);
    assert.equal(loaded[2].machineUnlocked, true);
    assert.equal(loaded[2].lastPlayedFaction, 'machine');

    assert.equal(loaded[3].magic, null);
    assert.equal(loaded[3].machine, null);
    assert.equal(loaded[3].machineUnlocked, false);

    // Clearing slot 2 resets slot 2 without touching slot 1
    clearSaveSlot(2);
    const afterClear = loadSaveSlots();
    assert.equal(afterClear[2].magic, null);
    assert.equal(afterClear[2].machine, null);
    assert.equal(afterClear[2].highestEpochCleared, 0);
    assert.equal(afterClear[2].machineUnlocked, false);
    assert.equal(afterClear[1].magic?.epoch, 2);
    assert.equal(afterClear[1].highestEpochCleared, 1);
  } finally {
    env.restore();
  }
});

test('Machine faction unlocks per slot only when Epoch 3 is won/cleared', () => {
  const env = installMockLocalStorage();
  try {
    assert.equal(MACHINE_UNLOCK_REQUIRED_EPOCH, 3);

    const e2Won: CampaignState = {
      ...createInitialCampaignState(true, 'magic', 1),
      epoch: 2,
      year: 4,
      playerWins: 3,
      aiWins: 1,
      phase: 'RESULT',
    };
    assert.equal(getCampaignClearedEpoch(e2Won), 2);
    assert.equal(hasClearedEpoch3(e2Won), false);

    const e3InProgress: CampaignState = {
      ...createInitialCampaignState(true, 'magic', 1),
      epoch: 3,
      year: 3,
      playerWins: 2,
      aiWins: 0,
      phase: 'PLAN',
    };
    assert.equal(getCampaignClearedEpoch(e3InProgress), 2);
    assert.equal(hasClearedEpoch3(e3InProgress), false);

    const e3Defeat: CampaignState = {
      ...createInitialCampaignState(true, 'magic', 1),
      epoch: 3,
      year: 4,
      playerWins: 1,
      aiWins: 3,
      phase: 'RESULT',
    };
    assert.equal(getCampaignClearedEpoch(e3Defeat), 2);
    assert.equal(hasClearedEpoch3(e3Defeat), false);

    saveCampaignToSlot(1, e3Defeat);
    assert.equal(loadSaveSlots()[1].machineUnlocked, false);

    // Winning Epoch 3 unlocks Machine in Slot 1 only
    const e3Cleared: CampaignState = {
      ...createInitialCampaignState(true, 'magic', 1),
      epoch: 3,
      year: 4,
      playerWins: 3,
      aiWins: 1,
      phase: 'RESULT',
    };
    assert.equal(getCampaignClearedEpoch(e3Cleared), 3);
    assert.equal(hasClearedEpoch3(e3Cleared), true);

    // Even winning by score after Year 5 unlocks Epoch 3
    const e3Year5Won: CampaignState = {
      ...createInitialCampaignState(true, 'magic', 3),
      epoch: 3,
      year: 5,
      playerWins: 2,
      aiWins: 1,
      phase: 'RESULT',
    };
    assert.equal(getCampaignClearedEpoch(e3Year5Won), 3);
    assert.equal(hasClearedEpoch3(e3Year5Won), true);

    saveCampaignState(e3Cleared);
    const slots = loadSaveSlots();
    assert.equal(slots[1].machineUnlocked, true);
    assert.equal(slots[1].highestEpochCleared, 3);
    assert.equal(slots[2].machineUnlocked, false);
    assert.equal(slots[3].machineUnlocked, false);
  } finally {
    env.restore();
  }
});

test('faction identity, mirrored arena layout, labels, and Machine player simulation work end-to-end', () => {
  // Magic player faction polarity
  assert.equal(resolveTeamAssetFaction('player', 'magic'), 'humanity');
  assert.equal(resolveTeamAssetFaction('ai', 'magic'), 'machines');
  assert.equal(resolveTeamClassSide('player', 'magic'), 'player');
  assert.equal(resolveTeamClassSide('ai', 'magic'), 'ai');
  assert.equal(getArenaLayoutForFaction('magic'), 'castle_west');
  assert.equal(getFactionCurrencyLabel('magic'), 'Valor');
  assert.equal(getFactionResourceLabel('magic'), 'Mana');
  assert.equal(getClassNameForSide('knight', 'player', 'magic'), 'Knight');
  assert.equal(getClassNameForSide('knight', 'ai', 'magic'), 'E-403');
  assert.equal(getTierNameForSide(2, 'player', 'magic'), 'Elite');
  assert.equal(getTierNameForSide(2, 'ai', 'magic'), 'Gen 2');

  // Machine player faction polarity
  assert.equal(resolveTeamAssetFaction('player', 'machine'), 'machines');
  assert.equal(resolveTeamAssetFaction('ai', 'machine'), 'humanity');
  assert.equal(resolveTeamClassSide('player', 'machine'), 'ai');
  assert.equal(resolveTeamClassSide('ai', 'machine'), 'player');
  assert.equal(getArenaLayoutForFaction('machine'), 'machines_west');
  assert.equal(getFactionCurrencyLabel('machine'), 'Chips');
  assert.equal(getFactionResourceLabel('machine'), 'Energy');
  assert.equal(getFactionForceLabel('machines'), 'Machines');
  assert.equal(getFactionBannerLabel('machines'), 'Machines');
  assert.equal(getClassNameForSide('knight', 'player', 'machine'), 'E-403');
  assert.equal(getClassNameForSide('knight', 'ai', 'machine'), 'Knight');
  assert.equal(getClassNameForSide('mage', 'player', 'machine'), 'Z4P');
  assert.equal(getTierNameForSide(3, 'player', 'machine'), 'Gen 3');
  assert.equal(getTierNameForSide(3, 'ai', 'machine'), 'Master');

  // Combat simulation & MVP when playing as Machine
  const weights = getDefaultPSOProfile();
  const sim = runBattleSimulation({
    playerFaction: 'machine',
    playerFormation: [
      makePlaced('p_e403', 'player', 'knight', 0, 3, 2),
      makePlaced('p_strider', 'player', 'archer', 2, 3, 2),
      makePlaced('p_z4p', 'player', 'mage', 2, 4, 2),
    ],
    aiFormation: [makePlaced('ai_k', 'ai', 'assassin', 0, 3, 1)],
    playerWeights: weights,
    aiWeights: weights,
    isOverclock: false,
    seed: 90210,
    recordTelemetry: true,
  });

  assert.equal(sim.playerFaction, 'machine');
  assert.equal(sim.winner, 'player');
  const mvp = computeBattleMvp(sim);
  assert.ok(mvp);
  assert.equal(mvp.team, 'player');
  assert.equal(mvp.factionLabel, 'Machines');
  assert.ok(['E-403', '==>', 'Z4P'].includes(mvp.baseName));
  assert.equal(mvp.tierLabel, 'Gen 2');
});
