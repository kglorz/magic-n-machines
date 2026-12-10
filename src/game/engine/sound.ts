import type { Team } from './types';

// Synthesized Web Audio cues (no external audio files)
let audioCtx: AudioContext | null = null;

function getAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playSweepTone(
  enabled: boolean,
  startFreq: number,
  endFreq: number,
  durationSec = 0.08,
  type: OscillatorType = 'triangle',
  gainPeak = 0.04,
  delaySec = 0
) {
  if (!enabled) return;
  const ctx = getAudio();
  if (!ctx) return;
  try {
    const startAt = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, startFreq), startAt);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startAt + Math.max(0.02, durationSec));
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + durationSec + 0.015);
  } catch {
    // Ignore audio context restrictions
  }
}

export function playTone(enabled: boolean, freq: number, durationSec = 0.08, type: OscillatorType = 'triangle', gainPeak = 0.05) {
  if (!enabled) return;
  const ctx = getAudio();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec + 0.01);
  } catch {
    // Ignore audio context restrictions
  }
}

export function playPlaceSound(enabled: boolean) {
  playTone(enabled, 420, 0.06, 'triangle', 0.04);
}

export function playUpgradeSound(enabled: boolean) {
  playTone(enabled, 523.25, 0.07, 'sine', 0.05);
  setTimeout(() => playTone(enabled, 659.25, 0.09, 'sine', 0.05), 55);
}

export function playVictorySound(enabled: boolean, won: boolean) {
  if (won) {
    playTone(enabled, 523.25, 0.09, 'triangle', 0.05);
    setTimeout(() => playTone(enabled, 659.25, 0.09, 'triangle', 0.05), 80);
    setTimeout(() => playTone(enabled, 783.99, 0.14, 'triangle', 0.05), 160);
  } else {
    playTone(enabled, 311.13, 0.1, 'sawtooth', 0.03);
    setTimeout(() => playTone(enabled, 261.63, 0.14, 'sawtooth', 0.03), 100);
  }
}

export function playEpochChronicleSound(enabled: boolean, winner: Team | null) {
  if (winner === 'player') {
    playSweepTone(enabled, 261.63, 261.63, 0.28, 'triangle', 0.032, 0.12);
    playSweepTone(enabled, 392, 392, 0.34, 'triangle', 0.032, 0.25);
    playSweepTone(enabled, 523.25, 523.25, 0.52, 'triangle', 0.033, 0.38);
    playSweepTone(enabled, 659.25, 659.25, 0.48, 'sine', 0.018, 0.38);
  } else if (winner === 'ai') {
    playSweepTone(enabled, 155.56, 77.78, 0.56, 'triangle', 0.034, 0.12);
    playSweepTone(enabled, 620, 330, 0.17, 'sine', 0.024, 0.25);
    playSweepTone(enabled, 370, 185, 0.35, 'sine', 0.026, 0.41);
  }
}

export function playTauntSound(enabled: boolean, team: Team) {
  if (!enabled) return;
  if (team === 'ai') {
    // Electronic sonar radar ping for Aggro Protocol
    playSweepTone(enabled, 680, 510, 0.11, 'sine', 0.032, 0);
    playSweepTone(enabled, 960, 820, 0.08, 'triangle', 0.022, 0.055);
  } else {
    // Antique brass/shield resonance for Iron Resolve
    playSweepTone(enabled, 310, 415, 0.12, 'triangle', 0.036, 0);
    playSweepTone(enabled, 465, 440, 0.1, 'sine', 0.024, 0.04);
  }
}

export function playStealthSound(enabled: boolean, team: Team) {
  if (!enabled) return;
  if (team === 'ai') {
    // Crisp electronic cloak chime
    playSweepTone(enabled, 760, 440, 0.09, 'sine', 0.024, 0);
  } else {
    // Soft airy shadow whoosh
    playSweepTone(enabled, 390, 210, 0.1, 'sine', 0.026, 0);
  }
}

export function playDecloakSound(enabled: boolean, team: Team) {
  if (!enabled) return;
  if (team === 'ai') {
    playSweepTone(enabled, 460, 740, 0.08, 'sine', 0.022, 0);
  } else {
    playSweepTone(enabled, 230, 420, 0.09, 'triangle', 0.022, 0);
  }
}

export function playSuperImpactSound(enabled: boolean, team: Team) {
  if (!enabled) return;
  if (team === 'ai') {
    playSweepTone(enabled, 620, 290, 0.12, 'triangle', 0.032, 0);
    playSweepTone(enabled, 920, 680, 0.07, 'sine', 0.02, 0.025);
  } else {
    playSweepTone(enabled, 280, 560, 0.11, 'triangle', 0.034, 0);
    playSweepTone(enabled, 440, 330, 0.09, 'sine', 0.022, 0.03);
  }
}

export function playExecutionSound(enabled: boolean, team: Team) {
  if (!enabled) return;
  if (team === 'ai') {
    // Crisp termination chime
    playSweepTone(enabled, 520, 980, 0.11, 'triangle', 0.035, 0);
    playSweepTone(enabled, 360, 180, 0.14, 'sawtooth', 0.02, 0.03);
  } else {
    // Deep execution finisher resonance
    playSweepTone(enabled, 260, 145, 0.15, 'triangle', 0.038, 0);
    playSweepTone(enabled, 523.25, 659.25, 0.11, 'sine', 0.026, 0.02);
  }
}

export function playShieldReflectionLaunchSound(enabled: boolean, team: Team) {
  if (!enabled) return;
  if (team === 'ai') {
    // Electronic barrier ripple & red energy fragment release
    playSweepTone(enabled, 640, 1140, 0.06, 'sawtooth', 0.016, 0);
    playSweepTone(enabled, 880, 520, 0.05, 'triangle', 0.016, 0.014);
  } else {
    // Crisp crystalline barrier chime & shard breakaway
    playSweepTone(enabled, 920, 1480, 0.065, 'triangle', 0.022, 0);
    playSweepTone(enabled, 1340, 1780, 0.05, 'sine', 0.014, 0.014);
  }
}

export function playRetaliationImpactSound(enabled: boolean, team: Team) {
  if (!enabled) return;
  if (team === 'ai') {
    // Brief electronic retaliation discharge impact
    playSweepTone(enabled, 780, 310, 0.075, 'square', 0.015, 0);
  } else {
    // Brief crystalline shard impact
    playSweepTone(enabled, 1280, 620, 0.075, 'triangle', 0.022, 0);
  }
}
