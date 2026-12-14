import manifest from '../../assets/audio/manifest.json' with { type: 'json' };
import type { GameSettings } from '../engine/types';

type Key = keyof typeof manifest.assets;
export type Music = Extract<Key, `music.${string}`>;
export type Cue = Exclude<Key, Music>;
type Mix = Pick<GameSettings, 'soundEnabled' | 'masterVolume' | 'musicVolume' | 'effectsVolume'>;
type Voice = { source: AudioBufferSourceNode; cue: Cue; priority: number; battle: boolean };
type Track = { source: AudioBufferSourceNode; level: GainNode };

function graph(ctx: AudioContext) {
  const master = ctx.createGain();
  const effects = ctx.createGain();
  const music = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.ratio.value = 12;
  master.gain.value = 0;
  effects.connect(master);
  music.connect(master);
  master.connect(limiter).connect(ctx.destination);
  return { ctx, master, effects, music };
}

const effects = (Object.keys(manifest.assets) as Key[]).filter((k): k is Cue => !k.startsWith('music.'));
const unitEffect = (key: Cue) => key.split('.').length === 3;
const fade = .72;

export class AudioManager {
  private bus?: ReturnType<typeof graph>;
  private mix?: Mix;
  private buffers = new Map<string, AudioBuffer>();
  private pending = new Map<string, Promise<AudioBuffer | undefined>>();
  private nextTake = new Map<Cue, number>();
  private voices = new Set<Voice>();
  private desired: Music | null = null;
  private track?: Track;
  private revision = 0;
  private warmed = new Set<'common' | 'units'>();

  get scoreBus() { return this.mix?.soundEnabled ? this.bus?.music : undefined; }

  configure(mix: Mix) {
    const changed = mix.soundEnabled !== this.mix?.soundEnabled;
    this.mix = mix;
    this.applyMix();
    if (!changed) return;
    if (!mix.soundEnabled) {
      this.stopEffects();
      this.warmed.clear();
    }
    this.syncScene();
  }

  private applyMix() {
    if (!this.bus || !this.mix) return;
    const { ctx, master, effects, music } = this.bus;
    const { soundEnabled, masterVolume, effectsVolume, musicVolume } = this.mix;
    master.gain.setTargetAtTime(soundEnabled ? masterVolume : 0, ctx.currentTime, .012);
    effects.gain.setTargetAtTime(effectsVolume, ctx.currentTime, .012);
    music.gain.setTargetAtTime(musicVolume, ctx.currentTime, .012);
  }

  // Called only by the interactive game, in a user gesture. Imports are inert.
  unlock = () => {
    if (!this.mix?.soundEnabled || typeof window === 'undefined' || !window.AudioContext) return;
    try {
      if (!this.bus) {
        this.bus = graph(new window.AudioContext({ latencyHint: 'interactive' }));
        this.applyMix();
        this.syncScene();
      }
      const { ctx } = this.bus;
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    } catch {
      // Audio devices can be unavailable even when the API exists.
    }
  };

  private load(file: string): Promise<AudioBuffer | undefined> {
    const ready = this.buffers.get(file);
    if (ready) return Promise.resolve(ready);
    const existing = this.pending.get(file);
    if (existing) return existing;
    const bus = this.bus;
    if (!bus) return Promise.resolve(undefined);
    const request = fetch('/src/assets/audio/' + file)
      .then(response => {
        if (!response.ok) throw new Error(response.statusText);
        return response.arrayBuffer();
      })
      .then(bytes => bus.ctx.decodeAudioData(bytes))
      .then(buffer => {
        if (this.bus === bus) this.buffers.set(file, buffer);
        return buffer;
      })
      .catch(() => undefined)
      .finally(() => { if (this.bus === bus) this.pending.delete(file); });
    this.pending.set(file, request);
    return request;
  }

  private preload(group: 'common' | 'units') {
    if (this.warmed.has(group)) return;
    this.warmed.add(group);
    const bus = this.bus;
    const files = effects.filter(k => unitEffect(k) === (group === 'units')).flatMap(k => manifest.assets[k]);
    const worker = async () => {
      while (files.length && this.bus === bus && this.mix?.soundEnabled) await this.load(files.shift()!);
    };
    for (let i = 0; i < 4; i++) void worker();
  }

  scene(key: Music | null) {
    if (key === this.desired) return;
    this.desired = key;
    this.syncScene();
  }

  private syncScene() {
    const revision = ++this.revision;
    const bus = this.bus;
    if (!bus) return;
    const { ctx } = bus;
    const retire = () => {
      if (!this.track) return;
      const { source, level } = this.track;
      const current = level.gain.value;
      level.gain.cancelScheduledValues(ctx.currentTime);
      level.gain.setValueAtTime(current, ctx.currentTime);
      level.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
      source.stop(ctx.currentTime + fade);
      this.track = undefined;
    };
    const key = this.desired;
    if (!this.mix?.soundEnabled || !key) return retire();
    void this.load(manifest.assets[key][0]).then(buffer => {
      if (revision !== this.revision) return;
      retire();
      if (!buffer) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const level = ctx.createGain();
      level.gain.setValueAtTime(0, ctx.currentTime);
      level.gain.linearRampToValueAtTime(.69, ctx.currentTime + fade);
      source.connect(level).connect(bus.music);
      source.onended = () => { source.disconnect(); level.disconnect(); };
      this.track = { source, level };
      source.start();
    });
    this.preload('common');
    if (key !== 'music.menu') this.preload('units');
    if (key === 'music.preparation') void this.load(manifest.assets['music.combat'][0]);
    if (key === 'music.combat') void this.load(manifest.assets['music.result'][0]);
  }

  play(cue: Cue, pan = 0, battle = false) {
    const bus = this.bus;
    if (!this.mix?.soundEnabled || !bus || bus.ctx.state !== 'running' || document.hidden) return;
    const files = manifest.assets[cue];
    const index = this.nextTake.get(cue) ?? 0;
    const buffer = this.buffers.get(files[index]);
    // Never schedule a late hit after a seek, pause or network stall.
    if (!buffer) { void this.load(files[index]); return; }
    const action = cue.split('.').pop();
    const priority = cue === 'drain' ? 2 : !battle || cue === 'sudden' || cue === 'battle' ? 4
      : action === 'move' ? 0 : action === 'impact' ? 1
      : action === 'attack' || action === 'passive' ? 2 : 3;
    const active = [...this.voices];
    if (active.filter(v => v.cue === cue).length >= (battle && cue !== 'drain' ? 2 : 1)) return;
    if (active.length >= 16) {
      const quiet = active.reduce((a, b) => a.priority <= b.priority ? a : b);
      if (quiet.priority >= priority) return;
      quiet.source.stop();
      this.voices.delete(quiet);
    }
    const source = bus.ctx.createBufferSource();
    const gain = bus.ctx.createGain();
    const panner = bus.ctx.createStereoPanner();
    source.buffer = buffer;
    gain.gain.value = [ .085, .145, .25, .39, .57 ][priority];
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    source.connect(gain).connect(panner).connect(bus.effects);
    const voice = { source, cue, priority, battle };
    this.voices.add(voice);
    this.nextTake.set(cue, (index + 1) % files.length);
    source.onended = () => {
      this.voices.delete(voice);
      source.disconnect();
      gain.disconnect();
      panner.disconnect();
    };
    source.start();
  }

  stopEffects(battleOnly = false) {
    for (const voice of this.voices) {
      if (battleOnly && !voice.battle) continue;
      voice.source.stop();
      this.voices.delete(voice);
    }
  }

  dispose() {
    this.revision++;
    this.stopEffects();
    void this.bus?.ctx.close().catch(() => {});
    this.bus = undefined;
    this.track = undefined;
    this.desired = null;
    this.buffers.clear();
    this.pending.clear();
    this.warmed.clear();
    this.nextTake.clear();
  }
}

export const audio = new AudioManager();
