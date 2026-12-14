import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import manifest from '../../assets/audio/manifest.json' with { type: 'json' };
import { UNIT_CLASS_IDS } from '../engine/classes';
import { runBattleSimulation, runHeadlessBattleBatch } from '../engine/framework/combat';
import { deploymentHex } from '../engine/hex';
import { createInitialCampaignState, exportSaveJson, getDefaultSettings, importSaveJson } from '../engine/persistence';
import type { Team, Tier } from '../engine/types';
import { audio } from './AudioManager';
import { battleCues, type Playback } from './battleCues';

test('the registry contains unique, audible PCM takes and stereo loops with continuous boundaries', () => {
  const hashes = new Set<string>();
  for (const [cue, files] of Object.entries(manifest.assets)) {
    const music = cue.startsWith('music.');
    assert.equal(files.length, cue.split('.').length === 3 ? 2 : 1);
    for (const file of files) {
      const wav = readFileSync(new URL('../../assets/audio/' + file, import.meta.url));
      const hash = createHash('sha256').update(wav).digest('hex');
      assert.ok(!hashes.has(hash), file);
      hashes.add(hash);
      assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
      assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ');
      assert.equal(wav.readUInt32LE(4), wav.length - 8);
      assert.equal(wav.readUInt16LE(20), 1);
      assert.equal(wav.readUInt16LE(22), music ? 2 : 1);
      assert.equal(wav.readUInt32LE(24), 24000);
      assert.equal(wav.readUInt16LE(34), 16);
      assert.equal(wav.readUInt32LE(40), wav.length - 44);
      const samples = new Int16Array(wav.buffer, wav.byteOffset + 44, (wav.length - 44) / 2);
      let power = 0, peak = 0;
      for (const sample of samples) {
        power += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
      }
      assert.ok(peak < 32767 && Math.sqrt(power / samples.length) > 300, file);
      if (music) {
        assert.ok(samples.length > 24 * 48000);
        for (const i of [0, 1]) assert.ok(Math.abs(samples[i] - samples[samples.length - 2 + i]) < 1500, file);
      } else {
        assert.equal(samples[0], 0);
        assert.equal(samples.at(-1), 0);
      }
    }
  }
});

function encounter(seed: number) {
  const formation = (team: Team) => UNIT_CLASS_IDS.map((classId, i) => ({
    classId, id: team + i, tier: ((i + seed) % 3 + 1) as Tier, ...deploymentHex(team, 0, i + 1),
  }));
  return { playerFormation: formation('player'), aiFormation: formation('ai'), seed, isOverclock: true };
}

test('rendered WebAssembly battles exercise every faction, class and action without changing snapshots', () => {
  const reached = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    const battle = runBattleSimulation({ ...encounter(seed), recordSnapshots: true });
    const frames = battle.snapshots!;
    const before = JSON.stringify(frames);
    let last: Playback = { battle, frame: frames[0], playing: true, introDone: false };
    assert.deepEqual(battleCues(null, last, 'magic'), [{ cue: 'battle', pan: 0 }]);
    for (const frame of frames) {
      const next = { ...last, frame, introDone: true };
      const cues = battleCues(last, next, 'magic');
      const swapped = battleCues(last, next, 'machine');
      for (const [i, { cue, pan }] of cues.entries()) {
        assert.ok(cue in manifest.assets && Math.abs(pan) <= 1);
        reached.add(cue);
        assert.ok(Math.abs(swapped[i].pan + pan) < 1e-8);
        assert.equal(swapped[i].cue, cue.replace(/^humanity|^machines/, side => side === 'machines' ? 'humanity' : 'machines'));
      }
      last = next;
    }
    assert.equal(JSON.stringify(frames) === before, true);
  }
  for (const side of ['humanity', 'machines']) for (const role of UNIT_CLASS_IDS) {
    for (const action of ['move', 'attack', 'impact', 'death', 'super', 'passive']) {
      const key = [side, role, action].join('.');
      assert.ok(reached.has(key), key);
    }
  }
  for (const cue of ['sudden', 'drain', 'machines.reflect', 'humanity.decloak', 'humanity.retaliation']) assert.ok(reached.has(cue));
});

test('repeated frames, pauses, seeks, restarts and effect tails cannot replay hits', () => {
  const battle = runBattleSimulation({ ...encounter(1), recordSnapshots: true });
  const frames = battle.snapshots!;
  const now = { battle, frame: frames[2], playing: true, introDone: true };
  const previous = { ...now, frame: frames[1] };
  assert.ok(battleCues(previous, now, 'magic').length);
  for (const prev of [now, { ...previous, playing: false }, { ...previous, battle: {} },
    { ...now, frame: frames[0] }, { ...now, frame: frames[3] }]) {
    assert.deepEqual(battleCues(prev, now, 'magic'), []);
  }
  assert.deepEqual(battleCues(previous, { ...now, playing: false }, 'magic'), []);
});

test('headless simulation stays deterministic with audio enabled and no browser device', () => {
  const input = encounter(5);
  const [a] = runHeadlessBattleBatch([input]);
  audio.configure({ ...getDefaultSettings(), soundEnabled: true });
  audio.unlock();
  audio.scene('music.combat');
  const [b] = runHeadlessBattleBatch([input]);
  assert.equal(audio.scoreBus, undefined);
  assert.deepEqual(a, b);
  audio.dispose();
});

test('audio settings migrate, clamp invalid levels and survive a save round trip', () => {
  const campaign = createInitialCampaignState(true, 'magic', 1);
  const settings = { ...getDefaultSettings(), soundEnabled: true, musicVolume: .37, effectsVolume: 0 };
  assert.deepEqual(importSaveJson(exportSaveJson(campaign, settings))?.settings, settings);
  const old = importSaveJson(JSON.stringify({ campaign, settings: { soundEnabled: true, masterVolume: 4, musicVolume: -1 } }));
  assert.equal(old?.settings?.soundEnabled, true);
  assert.equal(old?.settings?.masterVolume, 1);
  assert.equal(old?.settings?.musicVolume, 0);
  assert.equal(old?.settings?.effectsVolume, getDefaultSettings().effectsVolume);
});
