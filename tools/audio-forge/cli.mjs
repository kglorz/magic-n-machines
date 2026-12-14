import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { effects } from './effects.mjs';
import { music } from './music.mjs';
import { render } from './synth.mjs';

const check = process.argv.includes('--check');
const directory = new URL('../../src/assets/audio/', import.meta.url);
if (!check) mkdirSync(new URL('generated/', directory), { recursive: true });
const assets = {};
let size = 0, count = 0;
function output(filename, bytes) {
  const file = new URL(filename, directory);
  if (check) {
    const saved = filename.endsWith('.json')
      ? Buffer.from(readFileSync(file, 'utf8').replaceAll('\r\n', '\n'))
      : readFileSync(file);
    if (!saved.equals(bytes)) throw new Error('Stale audio asset ' + filename);
  } else writeFileSync(file, bytes);
}
function emit(key, score, takes = 1, seconds = 0) {
  if (key in assets) throw new Error('Duplicate cue ' + key);
  assets[key] = Array.from({ length: takes }, (_, take) => {
    const file = 'generated/' + key + (takes > 1 ? '-' + (take + 1) : '') + '.wav';
    const bytes = render(file, seconds, voice => score(voice, take));
    output(file, bytes);
    size += bytes.length;
    count++;
    return file;
  });
}
effects(emit);
music(emit);
output('manifest.json', Buffer.from(JSON.stringify({ schemaVersion: 1, assets }, null, 2) + '\n'));
console.log(check ? 'Verified' : 'Rendered', Object.keys(assets).length, 'cues in', count, 'WAV files,', size, 'bytes');
