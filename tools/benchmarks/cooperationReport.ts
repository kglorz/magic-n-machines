import { readFileSync } from 'node:fs';
import { SeededRNG } from '../../src/game/engine/rng';

type Row = Record<string, number>;
const rows = process.argv.slice(2).flatMap(file => {
  const [header, ...records] = readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const fields = header.split(',');
  return records.map(line => {
    const values = line.split(',').map(Number);
    return Object.fromEntries(fields.map((field, index) => [field, values[index]])) as Row;
  });
});
if (!rows.length) throw new Error('Provide one or more cooperation benchmark CSV files.');

function summarize(group: Row[]) {
  const sum = (key: string) => group.reduce((total, row) => total + row[key], 0);
  const mean = (key: string) => sum(key) / group.length;
  const baseline = sum('ga') + sum('pso');
  const time = mean('gaMs') + mean('psoMs');
  const scores = (suffix: string) => ({
    strategicWins: sum('strategy' + suffix), tacticalWins: sum('tactics' + suffix),
    tacticalFitness: mean('tacticFit' + suffix), combinedWins: sum('wins' + suffix),
    combinedFitness: mean('fitness' + suffix), transferWins: sum('transfer' + suffix),
  });
  // Resample whole fixture IDs to keep both controller modes and all six seeds together.
  const changes = new Map<number, number>();
  for (const row of group) changes.set(row.id, (changes.get(row.id) ?? 0) + row.wins2 - row.wins);
  const deltas = [...changes.values()];
  const rng = new SeededRNG(1585);
  const bootstrap = Array.from({ length: 10000 }, () =>
    deltas.reduce(total => total + rng.pick(deltas), 0) * 100 / (6 * group.length)).sort((a, b) => a - b);
  return {
    searches: group.length, reviews: group.filter(row => row.extra > 0).length,
    switches: group.filter(row => row.choice > 0).length,
    sequential: scores(''), reviewed: scores('2'),
    combinedWinChangePoints95: [bootstrap[250], bootstrap[9749]],
    baseline, extra: sum('extra'), meanSequentialMs: time, meanExtraMs: mean('extraMs'),
  };
}

console.log(JSON.stringify({
  all: summarize(rows),
  both: summarize(rows.filter(row => row.both)),
  machineOnly: summarize(rows.filter(row => !row.both)),
}, null, 2));
