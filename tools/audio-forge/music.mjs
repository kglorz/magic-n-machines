import { hz } from './synth.mjs';

// D minor, with raised C on the dominant. Negative roots denote minor chords.
// Melody rows occupy two bars, in eighth notes. Zero is a rest.
const scores = {
  menu: {
    bpm: 96, lead: 'flute', chords: [-38, 34, 41, 36, -38, -33, 34, 33],
    motif: [74,0,81,0,77,76,74,0, 70,0,74,77,0,74,0,0],
    answer: [69,72,77,0,81,0,79,77, 76,0,72,0,67,0,69,0],
  },
  preparation: {
    bpm: 112, lead: 'lute', chords: [41, 36, -38, 34, 41, -33, 34, 36],
    motif: [72,77,0,81,0,77,72,69, 67,0,72,0,76,79,76,0],
    answer: [74,0,69,74,77,0,76,74, 70,74,77,0,74,0,0,0],
  },
  combat: {
    bpm: 144, lead: 'chip', chords: [-38, -38, 34, 36, -38, 41, -31, 33],
    motif: [62,62,0,69,62,0,74,72, 69,65,62,0,65,64,60,0],
    answer: [58,0,65,70,69,0,65,62, 60,67,0,72,76,0,72,67],
  },
  result: {
    bpm: 80, lead: 'bell', chords: [34, 41, 36, -38, 34, -31, 33, -38],
    motif: [70,0,0,74,0,77,0,0, 72,0,69,0,0,0,0,0],
    answer: [67,0,72,0,76,0,0,79, 77,0,76,74,0,0,0,0],
  },
};

export function music(emit) {
  for (const [id, { bpm, lead, chords, motif, answer }] of Object.entries(scores)) {
    const step = 30 / bpm;
    const fight = id === 'combat';
    emit('music.' + id, v => {
      for (let bar = 0; bar < 16; bar++) {
        const chord = chords[bar % 8];
        const root = Math.abs(chord);
        const keys = [0, chord < 0 ? 3 : 4, 7, 12, 19];
        for (let i = 0; i < 8; i++) {
          const t = (8 * bar + i) * step;
          const pan = i % 2 ? .47 : -.47;
          const degree = [0, 2, 1, 3, 2, 4, 3, 1][i];
          const arp = hz(root + 12 + keys[degree]);
          if (id !== 'result' || i % 2 === 0) {
            v(fight ? 'fm' : 'lute', t, step * 2.3, arp, .155, arp, pan);
          }
          if (i === 0 || i === 4 || (fight && i % 2 === 0)) {
            const bass = hz(root + (i === 4 ? 7 : 0));
            v(fight ? 'chip' : 'sine', t, step * (fight ? 1.84 : 4), bass, .38, bass, 0, 1.35);
          }
          const row = bar % 4 < 2 ? motif : answer;
          let note = row[(bar % 2) * 8 + i];
          if (bar % 8 === 7) note = i === 0 ? (id === 'result' ? 74 : 69) : 0;
          if (note) {
            const f = hz(note + (bar >= 8 && fight ? 12 : 0));
            const duration = step * (row[(i + 1) % 8] ? 1.12 : 2.12);
            v(lead, t, duration, f, .31, f, -.12, lead === 'flute' ? 1 : 2.5);
            v(lead, t + 1.5 * step, duration, f, .079, f, .56);
          }
          if (bar >= 8 && i === 0) {
            for (const key of keys.slice(1, 3)) {
              const f = hz(root + key + 12);
              v('flute', t, step * 8.3, f, .108, f, .28, 1.4);
            }
          }
          if (id === 'result') continue;
          if (i === 0 || i === 4 || (fight && [3, 7].includes(i))) v('sine', t, .136, 142, .56, 34);
          if (i === 2 || i === 6) {
            v('noise', t, .13, 3200, fight ? .22 : .104, 950);
            v('sine', t, .109, 233, .159, 132);
          }
          if (i % 2 || fight) v('noise', t, .046, 5450, .071, 3850, pan);
        }
      }
    }, 1, step * 128);
  }
}
