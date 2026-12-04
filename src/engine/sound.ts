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
