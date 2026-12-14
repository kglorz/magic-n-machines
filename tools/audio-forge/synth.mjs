export const rate = 24000;
const tau = Math.PI * 2;
export const hz = note => 440 * 2 ** ((note - 69) / 12);

// Integer state per take. Adding a new cue never changes another cue's noise.
export function render(name, seconds, score) {
  let seed = 17;
  for (const c of name) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  const stereo = seconds > 0;
  const frames = Math.round(rate * (seconds || 4));
  const channels = stereo ? 2 : 1;
  const data = new Float32Array(frames * channels);
  let end = 0;
  // Music voices wrap their release and delay tails into the opening bar.
  function voice(shape, start, length, frequency, gain, target = frequency, pan = 0, decay = 3) {
    const offset = Math.round(start * rate);
    const n = Math.round(length * rate);
    const attack = Math.min(n / 5, rate * (shape === 'flute' ? .045 : shape === 'wind' ? .026 : .003));
    const left = gain * (stereo ? Math.sqrt((1 - pan) / 2) : 1);
    const right = gain * Math.sqrt((1 + pan) / 2);
    let phase = 0, low = 0, slow = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const f = frequency + (target - frequency) * t;
      phase += tau * f / rate;
      let sample;
      switch (shape) {
        case 'wind':
        case 'noise': {
          const input = noise();
          low += Math.min(.98, f * 4 / rate) * (input - low);
          slow += f * .6 / rate * (low - slow);
          sample = (low - slow) * 2.5;
          break;
        }
        case 'bell': sample = Math.sin(phase) + .56 * Math.sin(2.71 * phase) + .22 * Math.sin(4.17 * phase); break;
        case 'lute': sample = Math.sin(phase) + (1 - t) * (.48 * Math.sin(phase * 2) + .29 * Math.sin(phase * 3.01)); break;
        case 'flute': sample = Math.sin(phase + .12 * Math.sin(32 * i / rate)) + .15 * Math.sin(2 * phase); break;
        case 'fm': sample = Math.sin(phase + 2.9 * (1 - t) * Math.sin(phase * 2.42)); break;
        case 'chip': sample = Math.sin(phase) + .32 * Math.sin(3 * phase) + .18 * Math.sin(5 * phase); break;
        case 'sine': sample = Math.sin(phase); break;
        default: throw new Error(shape);
      }
      const env = Math.min(1, i / attack, (n - i - 1) / (rate * .012)) * Math.exp(-decay * t);
      const index = ((offset + i) % frames) * channels;
      data[index] += sample * env * left;
      if (stereo) data[index + 1] += sample * env * right;
    }
    end = Math.max(end, offset + n);
  }
  score(voice);
  if (!stereo && end > frames) throw new Error('Cue exceeds render buffer ' + name);
  const count = stereo ? data.length : end;
  let peak = 0;
  for (let i = 0; i < count; i++) peak = Math.max(peak, Math.abs(data[i]));
  if (!Number.isFinite(peak) || peak < .001) throw new Error('Invalid audio ' + name);
  const wav = Buffer.alloc(44 + count * 2);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(channels, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * channels * 2, 28);
  wav.writeUInt16LE(channels * 2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(count * 2, 40);
  const scale = (stereo ? 24300 : 21400) / peak;
  for (let i = 0; i < count; i++) wav.writeInt16LE(Math.round(data[i] * scale), 44 + i * 2);
  return wav;
}
