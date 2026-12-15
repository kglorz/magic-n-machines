import { readFileSync } from 'node:fs';

// Input is the native benchmark's numeric/enum CSV. Grouping by search keeps
// its repeated seeds, references and two candidate perspectives together.
function summarize(path: string) {
  const data = readFileSync(path);
  const [header, ...lines] = data.toString(data[0] === 255 ? 'utf16le' : 'utf8').trim().split(/\r?\n/);
  const fields = header.split(',');
  const rows = lines.map(line => {
    const cells = line.split(',');
    if (cells.length !== fields.length) throw new Error(`Malformed benchmark row in ${path}`);
    return Object.fromEntries(fields.map((field, i) => [field, cells[i]]));
  });
  const sum = (key: string) => rows.reduce((total, row) => total + Number(row[key]), 0);
  const panel = (wins: string, fitness: string) => ({
    wins: sum(wins), battles: 6 * rows.length, fitness: sum(fitness) / rows.length,
  });
  const reasons = new Map<string, { count: number; extended: number; wins: number; fitness: number }>();
  for (const row of rows) {
    for (let i = 1; i <= Number(row.attempts); i++) {
      const reason = row['reason' + i];
      const group = reasons.get(reason) ?? { count: 0, extended: 0, wins: 0, fitness: 0 };
      group.count++;
      group.extended += Number(row['extended' + i]);
      group.wins += Number(row['wins' + i]);
      group.fitness += Number(row['fitness' + i]);
      reasons.set(reason, group);
    }
  }
  const behavior = (prefix: string) => Object.fromEntries(fields.filter(key => key.startsWith(prefix))
    .map(key => [key.slice(prefix.length), key.endsWith('Idle') ? Math.max(...rows.map(r => Number(r[key]))) : sum(key)]));
  return {
    path, searches: rows.length, battles: sum('battles'), rounds: sum('rounds'), updates: sum('updates'),
    zeroUpdateSearches: rows.filter(r => Number(r.updates) === 0).length, promoted: sum('accepted'),
    current: panel('wins', 'fitness'), swapped: panel('mirrorWins', 'mirrorFitness'),
    holdout: panel('holdoutWins', 'holdoutFitness'), holdoutSwapped: panel('holdoutMirrorWins', 'holdoutMirrorFitness'),
    ...(sum('attempts') && {
      attempts: sum('attempts'), acceptance: sum('accepted') / sum('attempts'),
      subsequentByReason: Object.fromEntries([...reasons].map(([reason, g]) =>
        [reason, { ...g, battles: 6 * g.count, fitness: g.fitness / g.count }])),
    }),
    ...(fields.includes('selectedTicks') && { selected: behavior('selected'), fixed: behavior('fixed') }),
  };
}

console.log(JSON.stringify(process.argv.slice(2).map(summarize), null, 2));
