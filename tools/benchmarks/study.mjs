import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const spec = JSON.parse(readFileSync(new URL('study.v1.json', import.meta.url), 'utf8'));
const suites = ['matrix', 'learning', 'speed'];
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const wasm = 'build/framework/browser-single/mnm_study.mjs';

function sourceHash() {
  const files = ['framework/CMakeLists.txt', 'framework/benchmarks/study.cpp', 'tools/benchmarks/study.v1.json'];
  for (const dir of ['framework/include', 'framework/src']) {
    for (const path of readdirSync(dir, { recursive: true })) {
      if (/\.(cpp|hpp|h)$/.test(path)) files.push(dir + '/' + path.replaceAll('\\', '/'));
    }
  }
  return digest(files.sort().map(path => path + '\n' + readFileSync(path, 'utf8').replaceAll('\r', '')).join('\n'));
}

export function run(native, suite, backend) {
  const { count, seed, threads } = spec[suite];
  const args = [suite, count, seed, threads].map(String);
  console.error('Running', backend, ...args);
  return execFileSync(backend === 'native' ? native : process.execPath,
    backend === 'native' ? args : ['--input-type=module', '--eval',
      'await (await import(process.argv[1])).default({ arguments: process.argv.slice(2) })',
      pathToFileURL(resolve(wasm)).href, ...args], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
}

function parse(text, suite, backend) {
  const [heading, ...lines] = text.trim().split(/\r?\n/);
  const keys = heading.split(',');
  const plan = spec[suite];
  const width = { matrix: 12, learning: 36, speed: 1 }[suite];
  assert.equal(lines.length, plan.count * width);
  return lines.map(line => {
    const fields = line.split(',');
    assert.equal(fields.length, keys.length);
    const row = Object.fromEntries(keys.map((key, i) => {
      const value = fields[i];
      return [key, value === '' ? null : Number.isFinite(Number(value)) ? Number(value) : value];
    }));
    assert.equal(row.protocol, spec.protocol);
    assert.equal(row.suite, suite);
    assert.ok(Object.hasOwn(spec.configurations, row.config));
    assert.ok(row.gaBattles <= row.gaCap && row.psoBattles <= row.psoCap && row.reviewBattles <= row.reviewCap);
    assert.equal(row.scoringBattles, spec.trialsPerPanel * (row.machines === 'basic' ? 3 : 5));
    assert.ok(row.spent <= row.machineValor);
    // Matrix histories are built once before the three GA variants. Learning
    // observes one completed battle per Year and never trains on panel outcomes.
    const observationBattles = suite === 'learning' ? 1 : row.config === 'ga' ? row.history : 0;
    return { ...row, observationBattles, backend, workers: plan.threads, threading: plan.threads === 1 ? 'single' : 'independent-fixtures',
      rootSeed: plan.seed, difficulty: spec.difficulty };
  });
}

function check(rows) {
  const by = (suite, backend = 'native') => rows.filter(r => r.suite === suite && r.backend === backend);
  for (const batch of Object.values(Object.groupBy(by('matrix'), r => r.id))) {
    const configs = Object.fromEntries(batch.map(r => [r.config, r]));
    assert.equal(Object.keys(configs).length, 12);
    for (const r of batch) {
      for (const key of ['scenario', 'seed', 'novelFormation', 'humanValor', 'machineValor']) assert.equal(r[key], configs.rule[key]);
      assert.equal(r.humanity, 'basic');
      if (r.gaCap) assert.equal(r.gaCap, spec.gaCap);
      if (r.psoCap) assert.equal(r.psoCap, spec.psoCap);
    }
    for (const name of ['rule', 'ga', 'random_army']) {
      assert.equal(configs[name].machines, 'basic');
      assert.equal(configs[name].psoBattles, 0);
    }
    for (const name of ['pso', 'fixed', 'random_parameters', 'pso_no_mirror', 'pso_no_widening']) {
      assert.equal(configs[name].formation, configs.rule.formation);
      assert.equal(configs[name].gaBattles, 0);
    }
    assert.equal(configs.ga.formation, configs.hybrid.formation);
    assert.equal(configs.ga.formation, configs.ga_fixed.formation);
  }
  for (const pair of Object.values(Object.groupBy(by('learning'), r => [r.id, r.epoch, r.year].join('/')))) {
    assert.equal(pair.length, 2);
    assert.deepEqual(pair.map(r => r.config), ['reset', 'retain']);
    for (const key of ['scenario', 'seed', 'gaCap', 'psoCap', 'reviewCap', 'novelFormation']) assert.equal(pair[0][key], pair[1][key]);
    assert.equal(pair[0].gaCap, spec.gaCap);
    assert.equal(pair[0].psoCap, spec.learningPsoCap);
    assert.equal(pair[0].reviewCap, spec.reviewCap);
    if (pair[0].epoch === 1) {
      for (const key of ['formation', 'gaBattles', 'psoBattles', 'matchedWins', 'novelWins']) assert.equal(pair[0][key], pair[1][key]);
    }
  }
  const other = by('speed', 'wasm-node');
  for (const [i, row] of by('speed').entries()) {
    for (const [key, value] of Object.entries(row)) {
      if (key === 'backend' || key === 'compiler' || key.endsWith('Ms')) continue;
      const actual = other[i][key];
      if (key.endsWith('Fitness')) assert.ok(Math.abs(value - actual) < 1e-9);
      else assert.equal(value, actual, 'Native and Wasm mismatch at ' + i + ' ' + key);
    }
  }
}

function summarize(group) {
  const sum = key => group.reduce((s, r) => s + r[key], 0);
  const n = group.length;
  const result = { searches: n, trials: n * spec.trialsPerPanel };
  for (const key of ['gaBattles', 'generations', 'psoBattles', 'iterations', 'extensions', 'accepted', 'archiveStarts',
    'warmStarts', 'reviewBattles', 'archiveValidated', 'promoted', 'validationWins', 'matchedWins', 'novelWins',
    'humanTacticalWins', 'machineTacticalWins', 'scoringBattles', 'gaMs', 'psoMs', 'scoringMs', 'reviewMs']) {
    result[key] = group[0][key] === null ? null : +sum(key).toFixed(4);
  }
  for (const key of ['matchedFitness', 'novelFitness']) result[key] = +(sum(key) / n).toFixed(6);
  return result;
}

function attribution(rows) {
  const matrix = rows.filter(r => r.suite === 'matrix');
  const comparisons = [['pso', 'fixed'], ['hybrid', 'ga_fixed']];
  return comparisons.map(([candidate, reference]) => {
    const deltas = matrix.filter(r => r.config === candidate).map(row => {
      const before = matrix.find(r => r.id === row.id && r.config === reference);
      assert.equal(before.formation, row.formation);
      return [row.humanTacticalWins - before.humanTacticalWins, row.machineTacticalWins - before.machineTacticalWins];
    });
    const side = i => ({
      gain: deltas.reduce((sum, pair) => sum + pair[i], 0),
      improved: deltas.filter(pair => pair[i] > 0).length,
      declined: deltas.filter(pair => pair[i] < 0).length,
    });
    return { candidate, reference, fixtures: deltas.length, humanity: side(0), machines: side(1) };
  });
}

export function publish(native, directory, data) {
  const rows = data.flatMap(([suite, backend, text]) => parse(text, suite, backend));
  check(rows);
  const machine = os.cpus();
  const metadata = {
    commit: git('rev-parse', 'HEAD'), dirty: git('status', '--porcelain').length > 0, sourceSha256: sourceHash(),
    runnerSha256: digest(readFileSync(new URL(import.meta.url), 'utf8').replaceAll('\r', '')),
    cpu: machine[0].model.trim(), logicalProcessors: machine.length, ramBytes: os.totalmem(),
    platform: [os.platform(), os.release(), os.arch()].join(' '), node: process.version,
  };
  const binaries = { native: digest(readFileSync(native)), wasm: digest(readFileSync(wasm.replace(/mjs$/, 'wasm'))) };
  const actualWork = {
    ga: rows.reduce((n, r) => n + (r.reusedGa ? 0 : r.gaBattles), 0),
    pso: rows.reduce((n, r) => n + r.psoBattles, 0),
    policyReviews: rows.reduce((n, r) => n + r.reviewBattles, 0),
    observations: rows.reduce((n, r) => n + r.observationBattles, 0),
    scoring: rows.reduce((n, r) => n + r.scoringBattles, 0),
  };
  const groups = Object.groupBy(rows, r => [r.suite, r.config, r.backend].join('/'));
  const summary = Object.fromEntries(Object.entries(groups).map(([key, group]) => [key, summarize(group)]));
  const phases = Object.groupBy(rows.filter(r => r.suite === 'learning'), r => [r.epoch, r.style, r.config].join('/'));
  const epochs = Object.fromEntries(Object.entries(phases).map(([key, group]) => [key, summarize(group)]));
  const columns = Object.keys(rows[0]);
  const records = rows.map(row => columns.map(key => row[key]));
  const escape = value => value == null ? '' : /[",\n]/.test(String(value)) ? '"' + String(value).replaceAll('"', '""') + '"' : value;
  const csv = [[...columns, ...Object.keys(metadata)], ...records.map(values => [...values, ...Object.values(metadata)])];
  mkdirSync(directory, { recursive: true });
  writeFileSync(resolve(directory, 'results.csv'), csv.map(row => row.map(escape).join(',')).join('\n') + '\n');
  const info = JSON.stringify({ metadata, binaries, spec, actualWork, summary, epochs, attribution: attribution(rows), columns }, null, 2);
  writeFileSync(resolve(directory, 'results.json'), info.slice(0, -2) + ',\n  "records": [\n' +
    records.map(values => '    ' + JSON.stringify(values)).join(',\n') + '\n  ]\n}\n');
  console.table(Object.entries(summary).map(([group, r]) => ({
    group, trials: r.trials, matched: r.matchedWins, novel: r.novelWins, fitness: r.novelFitness,
    ga: r.gaBattles, pso: r.psoBattles, reviews: r.reviewBattles,
  })));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , executable, directory = 'build/study-results'] = process.argv;
  if (!executable) throw new Error('Specify the path to the native mnm_study executable.');
  const native = resolve(executable);
  const data = suites.map(suite => [suite, 'native', run(native, suite, 'native')]);
  data.push(['speed', 'wasm-node', run(native, 'speed', 'wasm-node')]);
  publish(native, directory, data);
}
