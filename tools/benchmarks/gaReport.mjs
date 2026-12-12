import { readFileSync } from 'node:fs';

function readTrials(path) {
  const raw = readFileSync(path);
  const [header, ...lines] = raw.toString(raw[0] === 255 ? 'utf16le' : 'utf8').trim().split(/\r?\n/);
  const columns = header.split(',');
  if (columns[0] !== 'id' || !lines.length) throw new Error(`Missing GA benchmark data in ${path}`);
  return lines.map(line => {
    const cells = line.split(',');
    if (cells.length !== columns.length) throw new Error(`Malformed GA benchmark row in ${path}`);
    return Object.fromEntries(columns.map((key, i) => [key, cells[i] === '' ? null : Number(cells[i])]));
  });
}

function summarize(rows) {
  const sum = key => rows.reduce((total, row) => total + row[key], 0);
  const mean = key => {
    const observed = rows.filter(row => row[key] !== null);
    return observed.length ? sum(key) / observed.length : null;
  };
  const trials = rows.length * 6;
  const audited = rows.filter(row => row.kept >= 0 && row.dropped >= 0);
  return {
    searches: rows.length,
    matched: { wins: sum('matched'), trials },
    varied: { wins: sum('varied'), trials },
    meanSearchBattles: mean('battles'),
    meanCompletedGenerations: mean('generations'),
    meanFinalistEvaluations: mean('finalists'),
    meanFirstCompositions: mean('firstComps'),
    meanFirstFormations: mean('firstForms'),
    meanLastCompositions: mean('lastComps'),
    meanLastFormations: mean('lastForms'),
    meanRemainingHpMargin: mean('hp'),
    ...(audited.length && { audited: audited.length, missed: audited.filter(row => row.dropped > row.kept).length }),
  };
}

const [referencePath, ...comparisonPaths] = process.argv.slice(2);
if (!referencePath) throw new Error('Usage: node tools/benchmarks/gaReport.mjs previous.csv [comparison.csv ...]');
const reference = readTrials(referencePath);
const regimes = ['cold', 'repeated', 'recentlySwitched', 'varied'];
const report = rows => ({
  ...summarize(rows),
  byRegime: Object.fromEntries(regimes.flatMap((name, id) => {
    const subset = rows.filter(row => row.regime === id);
    return subset.length ? [[name, summarize(subset)]] : [];
  })),
});
const result = comparisonPaths.map(path => {
  const rows = readTrials(path);
  if (rows.length !== reference.length || rows.some((row, i) =>
    ['id', 'year', 'regime', 'space', 'valor'].some(key => row[key] !== reference[i][key]))) {
    throw new Error(`Unpaired GA fixtures in ${path}`);
  }
  const pairs = { improved: 0, tied: 0, worsened: 0 };
  rows.forEach((row, i) => {
    const difference = row.matched + row.varied - reference[i].matched - reference[i].varied;
    pairs[difference > 0 ? 'improved' : difference < 0 ? 'worsened' : 'tied']++;
  });
  return { path, ...report(rows), pairs };
});
console.log(JSON.stringify([{ path: referencePath, ...report(reference) }, ...result], null, 2));
