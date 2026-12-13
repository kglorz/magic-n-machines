// Package raw trial records without rerunning a search. Use Node 24.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, totalmem } from 'node:os';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const [input = 'build', output = 'build/regression-report'] = process.argv.slice(2);
const load = name => readFileSync(join(input, name + '.jsonl'), 'utf8').trim().split(/\r?\n/).map(line => JSON.parse(line));
const revisions = new Map();
function commit(rev) {
  if (!revisions.has(rev)) revisions.set(rev, execFileSync('git', ['rev-parse', rev], { encoding: 'utf8' }).trim());
  return revisions.get(rev);
}
const before = commit('6fb11e6');
const after = commit(process.argv[4] ?? '33a3f4a');
const rows = [];
for (const version of ['a605589', '965fe62', 'live', 'corrected']) {
  const trials = load('check-' + version);
  if (trials.length !== 30) throw Error(version);
  for (const r of trials) {
    rows.push({ suite: 'checkpoint', backend: ['live','corrected'].includes(version) ? 'wasm' : 'typescript+wasm-score',
      threads: 1, revision: commit(version === 'live' ? '9f4eb4c' : version === 'corrected' ? after : version),
      id: r.i, arm: version, ...r });
  }
}
for (const [suite, count, threads, revision] of [
  ['strategy', 50, 3, before], ['tactics', 50, 4, before], ['learning', 5, 5, before],
  ...[3,13,16,37].map(id => ['counter-' + id, 1, 1, before]),
  ['original', 50, 4, before], ['confirm', 100, 4, after], ['recurring', 50, 4, after],
]) {
  const trials = load('reg-' + suite);
  if (trials.filter(r => r.arm === 'fixture').length !== count) throw Error(suite);
  for (const r of trials) rows.push({ suite, backend: 'native', threads, revision, ...r });
}
for (const name of ['previous', 'corrected', 'balanced', 'previous-final', 'corrected-final', 'balanced-final', 'timed', 'timed-previous', 'timed-opening']) {
  const trials = load('reg-' + name);
  if (trials.length !== (name === 'timed' ? 3 : name.startsWith('timed-') ? 10 : 30)) throw Error(name);
  const revision = name.includes('previous') ? commit('9f4eb4c') : name.startsWith('corrected') ? commit('afec7cc') : after;
  for (const r of trials) rows.push({ suite: 'opening', backend: 'wasm', threads: 1, revision, ...r, arm: name });
}
const warm = load('reg-warm');
if (warm.length !== 140) throw Error('Incomplete warm deployment comparison');
for (const r of warm) rows.push({ suite: 'warm', backend: 'wasm', threads: 1, revision: after, ...r });
const metadata = {
  schedules: {
    checkpoint: { ga: 192, pso: 240, optimizerSeed: '137821 + 120011 * id', finalSeedOffset: 400003 },
    native: { ga: 96, pso: 96, seed: '523981 + 120011 * id', finalSeedOffset: 400003, transferOffset: 700001 },
    learning: { ga: 96, pso: 128, review: 640, epochOffset: 7919 },
    counter: { ga: 576, offlineSelectionOffset: 2600003, finalOffset: 2800007 },
    warm: { ga: 96, pso: 128, seed: '2614501 + 13757 * id', prior: 'training-1-infiltration-0' },
    opening: { ga: 96, pso: 128, seed: '7319921 + 39419 * id', timedGaMs: 3000, timedPsoMs: 2000, maintenanceMs: 850 },
  },
  framework: '0.1.0', version: 'regression-1', rules: 13, policy: 1, board: 5, difficulty: 'normal', trials: 4,
  cpu: cpus()[0].model, logicalCores: cpus().length, ram: totalmem(), platform: platform(), release: release(),
  node: process.version, native: execFileSync('c++', ['--version'], { encoding: 'utf8' }).split(/\r?\n/)[0],
  before, after, campaignRunner: commit('HEAD:tools/benchmarks/campaignRegression.mjs'),
};
const sum = a => a.reduce((x,y) => x+y, 0);
const mean = a => sum(a) / a.length;
const wins = row => row.hybrid ? sum(row.hybrid.map(x => +x.won)) : row.wins;
const groups = Object.groupBy(rows.filter(r => r.hybrid || r.wins != null), r => r.suite + '.' + r.arm);
const summary = Object.fromEntries(Object.entries(groups).map(([key, group]) => {
  const metrics = { n: group.length, wins: sum(group.map(wins)), battles: group.length * 4 };
  for (const k of ['fitness','hp','survivors','ticks','ga','gaMs','pso','psoMs','advanced','generations','validation','transfer']) {
    if (group.every(r => r[k] != null)) metrics[k] = mean(group.map(r => r[k]));
  }
  return [key, metrics];
}));

// Resample whole paired fixtures. Streams on the same deployment are dependent.
function paired(left, right) {
  const paired = groups[left].map(a => {
    const b = groups[right].find(r => r.id === a.id);
    if (!b) throw Error(right + ' missing trial ' + a.id);
    return (wins(a) - wins(b)) / 4;
  });
  let state = 281849;
  const samples = Array.from({ length: 10000 }, () => mean(paired.map(() => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return paired[Math.floor(state / 2 ** 32 * paired.length)];
  }))).sort((a,b) => a - b);
  return { left, right, n: paired.length, difference: mean(paired), lower: samples[249], upper: samples[9749] };
}
groups.previous = [...groups['tactics.B'], ...groups['original.B']];
const comparisons = [
  paired('checkpoint.live','checkpoint.a605589'), paired('checkpoint.live','checkpoint.965fe62'),
  paired('strategy.ga','strategy.lottery'), paired('strategy.ga','strategy.fixed'),
  paired('tactics.B','tactics.A'), paired('tactics.B','tactics.uniform'),
  paired('confirm.B','previous'), paired('recurring.repeat','recurring.reset'),
  paired('warm.B','warm.fresh'), paired('warm.B','warm.incumbent'),
  paired('opening.timed-opening','opening.timed-previous'),
  paired('opening.corrected-final','opening.previous-final'), paired('opening.balanced-final','opening.previous-final'),
];
for (const row of rows) {
  row.protocol = metadata.version;
  row.framework = metadata.framework;
  row.rules ??= metadata.rules;
  row.policy ??= metadata.policy;
  row.board = metadata.board;
  row.cpu = metadata.cpu;
  row.difficulty = metadata.difficulty;
  if (row.suite === 'checkpoint') {
    const same = groups['checkpoint.live'].find(x => x.id === row.id);
    if (JSON.stringify(same.playerFormation) !== JSON.stringify(row.playerFormation)) throw Error('Mismatched deployment');
  }
  if (row.suite === 'confirm' && row.arm === 'B' && row.army !== groups.previous.find(x => x.id === row.id).army)
    throw Error('PSO comparison changed GA winner');
}
const columns = [...new Set(rows.flatMap(row => Object.keys(row)))];
const quote = v => v == null ? '' : '"' + (typeof v === 'object' ? JSON.stringify(v) : String(v)).replaceAll('"', '""') + '"';
mkdirSync(output, { recursive: true });
// One line per trial keeps diffs readable when rerunning individual fixtures.
const header = JSON.stringify({ metadata, summary, comparisons }, null, 2).slice(0, -2);
const records = rows.map(row => JSON.stringify(row)).join(',\n    ');
writeFileSync(join(output, 'results.json'), header + ',\n  "rows": [\n    ' + records + '\n  ]\n}\n');
writeFileSync(join(output, 'results.csv'), columns.join(',') + '\n' + rows.map(row => columns.map(k => quote(row[k])).join(',')).join('\n') + '\n');
console.log(JSON.stringify({ metadata, comparisons, count: rows.length }, null, 2));
