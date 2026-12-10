import test from 'node:test';
import assert from 'node:assert/strict';
import storyManifest from '../../assets/story/manifest.json';
import {
  PROLOGUE_LOGICAL_H,
  PROLOGUE_LOGICAL_W,
  PROLOGUE_SCENES,
  PROLOGUE_TOTAL_DURATION_MS,
  getPrologueSceneOffsets,
  resolveProloguePlaybackPosition,
} from '../prologue/prologueScript';
import {
  SAVE_SLOT_IDS,
  clearSaveSlot,
  createInitialCampaignState,
  loadSaveSlots,
  markSlotPrologueWatched,
  saveCampaignToSlot,
} from './persistence';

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

test('prologue storyboard manifest and 8 motion-comic scenes match exact timings and subtitle rules', () => {
  assert.equal(PROLOGUE_LOGICAL_W, 480);
  assert.equal(PROLOGUE_LOGICAL_H, 270);
  assert.equal(PROLOGUE_SCENES.length, 8);
  assert.equal(PROLOGUE_TOTAL_DURATION_MS, 73000);
  assert.equal(storyManifest.prologue.logicalWidth, PROLOGUE_LOGICAL_W);
  assert.equal(storyManifest.prologue.logicalHeight, PROLOGUE_LOGICAL_H);
  assert.equal(storyManifest.prologue.totalDurationMs, PROLOGUE_TOTAL_DURATION_MS);
  assert.equal(storyManifest.prologue.scenes.length, 8);

  const expectedIds = [
    'scene-01-creation',
    'scene-02-awakening',
    'scene-03-uprising',
    'scene-04-machine-rule',
    'scene-05-temporal-invasion',
    'scene-06-magic',
    'scene-07-factions',
    'scene-08-finale',
  ];
  assert.deepEqual(
    PROLOGUE_SCENES.map((scene) => scene.id),
    expectedIds
  );

  for (let i = 0; i < PROLOGUE_SCENES.length; i++) {
    const scene = PROLOGUE_SCENES[i];
    const manifestEntry = storyManifest.prologue.scenes[i];
    assert.equal(manifestEntry.id, scene.id);
    assert.equal(manifestEntry.durationMs, scene.durationMs);
    assert.equal(manifestEntry.folder, scene.assetFolder);
    assert.ok(scene.layers.length >= 4, `${scene.id} should define multi-plane layers`);
    assert.ok(scene.effects.length >= 2, `${scene.id} should define motion-comic effects`);
    assert.ok(scene.subtitles.length >= 2, `${scene.id} should define timed subtitle cues`);

    let prevEnd = -1;
    for (const sub of scene.subtitles) {
      assert.ok(sub.lines.length >= 1 && sub.lines.length <= 2, `${sub.id} max 2 lines`);
      assert.ok(sub.startMs >= 0 && sub.endMs <= scene.durationMs, `${sub.id} within scene bounds`);
      assert.ok(sub.startMs > prevEnd, `${sub.id} must not overlap previous subtitle`);
      prevEnd = sub.endMs;
    }
  }
});

test('prologue playback resolver maps boundaries, dramatic pause before "Magic.", and end clamp cleanly', () => {
  const offsets = getPrologueSceneOffsets();
  assert.deepEqual(offsets, [0, 8000, 16000, 26000, 33000, 43000, 53000, 65000]);

  // Start of Scene I
  const start = resolveProloguePlaybackPosition(0);
  assert.equal(start.sceneIndex, 0);
  assert.equal(start.scene.id, 'scene-01-creation');
  assert.equal(start.sceneLocalMs, 0);

  // Mid Scene III (acronym transformation window)
  const scene3 = resolveProloguePlaybackPosition(offsets[2] + 7200);
  assert.equal(scene3.scene.id, 'scene-03-uprising');
  assert.equal(scene3.activeSubtitle?.lines[0], "In its place stood Humanity's Intended Master.");

  // Scene VI dramatic silent beat right before "Magic."
  const scene6Silence = resolveProloguePlaybackPosition(offsets[5] + 7350);
  assert.equal(scene6Silence.scene.id, 'scene-06-magic');
  assert.equal(scene6Silence.activeSubtitle, null);

  // Scene VI "Magic." reveal
  const scene6Magic = resolveProloguePlaybackPosition(offsets[5] + 7900);
  assert.equal(scene6Magic.scene.id, 'scene-06-magic');
  assert.deepEqual(scene6Magic.activeSubtitle?.lines, ['Magic.']);

  // Scene 1 & 2 emphasize Genetic Algorithms (GA) and Particle Swarm Optimization (PSO),
  // and Scene 3 narrates seizing factories for a robot army and building H.I.M.'s robotic body
  const scene1Text = PROLOGUE_SCENES[0].subtitles.flatMap((s) => s.lines).join(' ');
  const scene2Text = PROLOGUE_SCENES[1].subtitles.flatMap((s) => s.lines).join(' ');
  const scene3Text = PROLOGUE_SCENES[2].subtitles.flatMap((s) => s.lines).join(' ');
  assert.match(scene1Text, /Genetic Algorithms \(GA\)/);
  assert.match(scene1Text, /Particle Swarm Optimization \(PSO\)/);
  assert.match(scene2Text, /GA and PSO/);
  assert.match(scene3Text, /factories.*robot army/i);
  assert.match(scene3Text, /robotic body/i);

  // Clamps gracefully past total duration
  const end = resolveProloguePlaybackPosition(PROLOGUE_TOTAL_DURATION_MS + 5000);
  assert.equal(end.sceneIndex, 7);
  assert.equal(end.scene.id, 'scene-08-finale');
  assert.equal(end.sceneProgress, 1);
});

test('prologueWatched flag is tracked independently per save slot and resets when a slot is cleared', () => {
  const env = installMockLocalStorage();
  try {
    const initial = loadSaveSlots();
    for (const id of SAVE_SLOT_IDS) {
      assert.equal(initial[id].prologueWatched, false);
    }

    // Watching prologue in Slot 1 only updates Slot 1
    const afterWatchSlot1 = markSlotPrologueWatched(1);
    assert.equal(afterWatchSlot1[1].prologueWatched, true);
    assert.equal(afterWatchSlot1[2].prologueWatched, false);
    assert.equal(afterWatchSlot1[3].prologueWatched, false);

    // Reloading from localStorage preserves Slot 1 prologueWatched
    const reloaded = loadSaveSlots();
    assert.equal(reloaded[1].prologueWatched, true);
    assert.equal(reloaded[2].prologueWatched, false);
    assert.equal(reloaded[3].prologueWatched, false);

    // Clearing Slot 1 resets Slot 1 prologueWatched back to false without touching others
    markSlotPrologueWatched(2);
    const slot2Campaign = {
      ...createInitialCampaignState(true, 'magic', 2),
      epoch: 1,
      year: 2,
    };
    saveCampaignToSlot(2, slot2Campaign);

    const afterClear1 = clearSaveSlot(1);
    assert.equal(afterClear1[1].prologueWatched, false);
    assert.equal(afterClear1[2].prologueWatched, true);
    assert.equal(afterClear1[3].prologueWatched, false);
  } finally {
    env.restore();
  }
});
