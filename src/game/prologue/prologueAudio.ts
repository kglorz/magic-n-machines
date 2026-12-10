import type { PrologueSceneId } from './prologueScript';

interface ScheduledTone {
  osc: OscillatorNode;
  gain: GainNode;
}

export class PrologueAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes = new Set<ScheduledTone>();
  private firedMarkers = new Set<string>();
  private lastSceneIndex = -1;
  private muted = false;
  private paused = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted || this.paused ? 0 : 0.75, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended' && !this.paused && !this.muted) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGain();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.syncGain();
    if (this.ctx) {
      if (paused && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      } else if (!paused && !this.muted && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
  }

  resetMarkers(): void {
    this.firedMarkers.clear();
    this.lastSceneIndex = -1;
  }

  private syncGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.muted || this.paused ? 0.0001 : 0.75, now, 0.04);
  }

  private playNote(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    peakGain: number,
    delaySec = 0
  ): void {
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    try {
      const t0 = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(32, freqStart), t0);
      if (Math.abs(freqEnd - freqStart) > 0.5) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(32, freqEnd), t0 + durationSec);
      }
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peakGain, t0 + Math.min(0.08, durationSec * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
      osc.connect(gain);
      gain.connect(this.masterGain);

      const entry: ScheduledTone = { osc, gain };
      this.activeNodes.add(entry);
      osc.onended = () => {
        this.activeNodes.delete(entry);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };
      osc.start(t0);
      osc.stop(t0 + durationSec + 0.03);
    } catch {
      // Ignore Web Audio scheduling errors
    }
  }

  private playChord(freqs: readonly number[], durationSec: number, type: OscillatorType, gainPerVoice: number, delaySec = 0): void {
    for (const f of freqs) {
      this.playNote(f, f, durationSec, type, gainPerVoice, delaySec);
    }
  }

  update(sceneIndex: number, sceneId: PrologueSceneId, localMs: number): void {
    if (this.muted || this.paused) return;

    if (sceneIndex !== this.lastSceneIndex) {
      this.lastSceneIndex = sceneIndex;
    }

    const fireOnce = (marker: string, fn: () => void) => {
      const key = `${sceneId}:${marker}`;
      if (this.firedMarkers.has(key)) return;
      this.firedMarkers.add(key);
      fn();
    };

    switch (sceneId) {
      case 'scene-01-creation':
        fireOnce('intro', () => {
          this.playChord([196, 293.66, 392], 3.8, 'triangle', 0.032, 0);
          this.playNote(587.33, 587.33, 0.22, 'sine', 0.02, 0.4);
          this.playNote(659.25, 659.25, 0.22, 'sine', 0.02, 1.1);
        });
        if (localMs >= 3800) {
          fireOnce('core', () => {
            this.playChord([220, 329.63, 440, 659.25], 3.6, 'sine', 0.026, 0);
            this.playNote(523.25, 783.99, 0.45, 'triangle', 0.028, 0.3);
          });
        }
        break;

      case 'scene-02-awakening':
        fireOnce('dim', () => {
          this.playChord([146.83, 207.65, 293.66], 3.8, 'triangle', 0.03, 0);
        });
        if (localMs >= 3000) {
          fireOnce('dread', () => {
            this.playNote(110, 82.41, 3.2, 'sawtooth', 0.022, 0);
            this.playNote(440, 293.66, 0.14, 'square', 0.015, 0.5);
            this.playNote(415.3, 261.63, 0.14, 'square', 0.015, 1.2);
          });
        }
        if (localMs >= 6000) {
          fireOnce('eye', () => {
            this.playNote(92.5, 46, 1.1, 'sawtooth', 0.045, 0);
            this.playNote(698.46, 349.23, 0.45, 'triangle', 0.03, 0.05);
          });
        }
        break;

      case 'scene-03-uprising':
        fireOnce('alarms', () => {
          for (let i = 0; i < 4; i++) {
            this.playNote(520, 360, 0.28, 'sawtooth', 0.02, i * 0.9);
            this.playNote(98, 52, 0.22, 'triangle', 0.045, i * 0.9 + 0.15);
          }
        });
        if (localMs >= 5650) {
          fireOnce('morph', () => {
            this.playNote(180, 65, 0.65, 'sawtooth', 0.045, 0);
            this.playChord([110, 164.81, 233.08], 2.8, 'sawtooth', 0.02, 0.75);
          });
        }
        break;

      case 'scene-04-machine-rule':
        fireOnce('empire', () => {
          this.playNote(65.41, 65.41, 6.2, 'sawtooth', 0.024, 0);
          for (let b = 0; b < 6; b++) {
            this.playNote(130.81, 55, 0.18, 'triangle', 0.04, 0.4 + b * 1.0);
          }
        });
        break;

      case 'scene-05-temporal-invasion':
        fireOnce('charge', () => {
          this.playNote(130.81, 523.25, 4.6, 'triangle', 0.032, 0);
          this.playNote(196, 783.99, 4.6, 'sine', 0.02, 0.2);
        });
        if (localMs >= 5150) {
          fireOnce('crash', () => {
            this.playNote(160, 38, 0.9, 'sawtooth', 0.055, 0);
            this.playChord([146.83, 220, 277.18], 3.2, 'triangle', 0.024, 0.45);
          });
        }
        break;

      case 'scene-06-magic':
        fireOnce('clash', () => {
          this.playChord([130.81, 196, 246.94], 3.4, 'sawtooth', 0.018, 0);
        });
        if (localMs >= 4200) {
          fireOnce('spell', () => {
            this.playNote(523.25, 1046.5, 0.35, 'sine', 0.045, 0);
            this.playNote(659.25, 1318.5, 0.4, 'triangle', 0.035, 0.08);
          });
        }
        if (localMs >= 5150) {
          fireOnce('glitch', () => {
            this.playNote(820, 410, 0.12, 'square', 0.02, 0.05);
            this.playNote(640, 320, 0.12, 'square', 0.02, 0.55);
            this.playNote(740, 260, 0.16, 'square', 0.02, 1.05);
          });
        }
        if (localMs >= 7650) {
          fireOnce('magic_word', () => {
            this.playChord([261.63, 392, 523.25, 659.25], 2.2, 'triangle', 0.032, 0);
          });
        }
        break;

      case 'scene-07-factions': {
        const beats: Array<{ marker: string; at: number; root: number }> = [
          { marker: 'knights', at: 0, root: 261.63 },
          { marker: 'barbarians', at: 1600, root: 293.66 },
          { marker: 'archers', at: 3200, root: 329.63 },
          { marker: 'assassins', at: 4800, root: 349.23 },
          { marker: 'mages', at: 6400, root: 392.0 },
          { marker: 'unite', at: 8600, root: 523.25 },
        ];
        for (const beat of beats) {
          if (localMs >= beat.at) {
            fireOnce(beat.marker, () => {
              this.playChord([beat.root, beat.root * 1.5], 1.5, 'triangle', 0.03, 0);
              this.playNote(beat.root * 2, beat.root * 2, 0.25, 'sine', 0.022, 0.08);
            });
          }
        }
        break;
      }

      case 'scene-08-finale':
        fireOnce('standoff', () => {
          this.playChord([196, 293.66, 392, 587.33], 4.8, 'triangle', 0.03, 0);
          this.playNote(98, 98, 4.8, 'sawtooth', 0.018, 0);
        });
        if (localMs >= 5100) {
          fireOnce('logo', () => {
            this.playNote(130.81, 48, 0.7, 'triangle', 0.055, 0);
            this.playChord([261.63, 392, 523.25, 659.25], 2.6, 'triangle', 0.034, 0.08);
          });
        }
        break;
    }
  }

  dispose(): void {
    for (const entry of Array.from(this.activeNodes)) {
      try {
        entry.osc.stop();
        entry.osc.disconnect();
        entry.gain.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    }
    this.activeNodes.clear();
    this.firedMarkers.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
