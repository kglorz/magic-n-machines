import { SeededRNG } from '../../game/engine/rng';
import { seedFor } from '../core/protocol';
import { check, primary, type Arm, type Budget, type Order, type Branch } from './design';
import type { Match } from './runner';

export type Outcome = Pick<
  Match,
  'run' | 'checkpoint' | 'sequence' | 'branch' | 'arm' | 'role' | 'index' | 'caseKey' | 'win'
>;
export const ratio = (n: number, d: number) => (d ? n / d : null);
const mean = (xs: number[]) =>
  ratio(
    xs.reduce((a, b) => a + b, 0),
    xs.length,
  );
export const ordinary = (m: Outcome) => m.role === 'test' && m.branch === 'updating';
export function quantile(values: number[], p: number) {
  if (!values.length) return null;
  const x = [...values].sort((a, b) => a - b),
    i = (x.length - 1) * p;
  return x[Math.floor(i)] + (x[Math.ceil(i)] - x[Math.floor(i)]) * (i - Math.floor(i));
}
export function rates(rows: Match[]) {
  const n = rows.length,
    wins = rows.filter((m) => m.win).length;
  const scorelines = Object.fromEntries(
    ['3-0', '3-1', '3-2', '2-3', '1-3', '0-3'].map((score) => [
      score,
      rows.filter((m) => m.score === score).length,
    ]),
  );
  return {
    n,
    wins,
    rate: ratio(wins, n),
    scorelines,
    sweeps: scorelines['3-0'],
    sweepRate: ratio(scorelines['3-0'], n),
    meanYears: mean(rows.map((m) => m.years.length)),
    saturated: n > 0 && (wins === n || wins === 0),
    years: [1, 2, 3, 4, 5].map((year) => {
      const reached = rows.filter((m) => m.years.length >= year);
      const wins = reached.filter((m) => m.years[year - 1].winner === 'ai').length;
      return {
        year,
        wins,
        reached: reached.length,
        reachRate: ratio(reached.length, n),
        winRate: ratio(wins, reached.length),
      };
    }),
  };
}
// Generate once and reuse the same replicate indices across every endpoint and budget.
export function draws(orders: Pick<Order, 'run' | 'sequence'>[], namespace: string) {
  const groups = Array.from({ length: 8 }, (_, i) =>
    orders
      .filter((o) => o.sequence === i + 1)
      .map((o) => o.run)
      .sort((a, b) => a - b),
  );
  check(
    orders.length === 32 &&
      new Set(orders.map((o) => o.run)).size === 32 &&
      groups.every((g) => g.length === 4),
    'Incomplete order strata',
  );
  const rng = new SeededRNG(seedFor(namespace, 'paired-run-bootstrap'));
  return Array.from({ length: 10000 }, () => groups.flatMap((g) => g.map(() => rng.pick(g))));
}
export function interval(byRun: Map<number, number>, samples: number[][]) {
  if (byRun.size !== 32 || [...byRun.values()].some((v) => !Number.isFinite(v))) return null;
  const values = samples.map((row) => row.reduce((sum, id) => sum + byRun.get(id)!, 0) / row.length);
  check(values.every(Number.isFinite), 'Bootstrap run missing');
  const lower = quantile(values, 0.025),
    upper = quantile(values, 0.975);
  return { estimate: mean([...byRun.values()]), lower, upper, degenerate: lower === upper };
}
export function contrasts(v: Partial<Record<Arm, number>>, budget: Budget): Record<string, number> {
  const { H, G, P, D, R, F } = v as Record<Arm, number>;
  return {
    hybridMinusGa: 100 * (H - G),
    hybridMinusPso: 100 * (H - P),
    defaultMinusBasic: 100 * (D - R),
    psoMinusDefault: 100 * (P - D),
    controllerPackageInteraction: 100 * (H - G - (P - R)),
    ...(budget === 'equal_component'
      ? { hybridMinusGaDefault: 100 * (H - F), tuningInteraction: 100 * (H - F - (P - D)) }
      : {}),
  };
}
export function recovery(prior: number[], post: number[]) {
  const baseline = prior.length === 5 ? mean(prior) : null;
  if (!baseline || !post.length)
    return { baseline, initialChangePP: null, noDrop: null, recoveredAt: null, censored: null };
  const initialChangePP = 100 * (post[0] - baseline);
  const noDrop = initialChangePP >= 0;
  let recoveredAt: number | null = null,
    consecutive = 0;
  if (!noDrop)
    for (const [i, rate] of post.entries()) {
      consecutive = rate >= 0.9 * baseline ? consecutive + 1 : 0;
      if (consecutive === 3) {
        recoveredAt = i + 1;
        break;
      }
    }
  return {
    baseline,
    initialChangePP,
    noDrop,
    recoveredAt,
    censored: noDrop ? null : recoveredAt === null,
    observedThrough: post.length,
  };
}
function pairedWindow(group: Outcome[], start: number) {
  const at = (cp: number, branch: Branch = 'updating') => {
    const rows = group.filter((m) => m.checkpoint === cp && m.branch === branch);
    if (
      rows.length !== 4 ||
      new Set(rows.map((m) => m.caseKey)).size !== 4 ||
      rows
        .map((m) => m.index)
        .sort()
        .join() !== '1,2,3,4'
    )
      return null;
    return {
      rate: rows.filter((m) => m.win).length / 4,
      keys: rows
        .sort((a, b) => a.index - b.index)
        .map((m) => m.caseKey)
        .join('|'),
    };
  };
  const prior = Array.from({ length: 5 }, (_, i) => at(start - 5 + i)?.rate).filter(
    (v): v is number => v != null,
  );
  const post: number[] = [],
    frozen: number[] = [],
    previous: number[] = [];
  for (let cp = start; cp < start + 25; cp++) {
    const a = at(cp),
      f = at(cp, 'frozen'),
      p = at(cp, 'previous_history');
    if (!a || !f || !p || a.keys !== p.keys || a.keys !== f.keys) break;
    post.push(a.rate);
    frozen.push(100 * (a.rate - f.rate));
    previous.push(100 * (a.rate - p.rate));
  }
  const differences = (prefix: string, values: number[]) => ({
    [prefix + 'Transfer']: values[0] ?? null,
    [prefix + 'Following24']: values.length === 25 ? mean(values.slice(1)) : null,
    [prefix + 'Inclusive25']: values.length === 25 ? mean(values) : null,
  });
  return {
    start,
    complete: prior.length === 5 && post.length === 25,
    prior,
    post,
    effects: { ...differences('vsFrozen', frozen), ...differences('vsPrevious', previous) },
    ...recovery(prior, post),
  };
}
export function adaptation(rows: Outcome[], orders: Pick<Order, 'run'>[], samples?: number[][]) {
  return primary.map((arm) => {
    const perRun = orders.map(({ run }) => {
      const group = rows.filter((m) => m.arm === arm && m.run === run && m.role === 'test');
      const switches = [26, 51, 76].map((cp) => pairedWindow(group, cp));
      const effects = Object.fromEntries(
        Object.keys(switches[0].effects).map((key) => {
          const values = switches.map((s) => s.effects[key]);
          return [key, values.every((v): v is number => v !== null) ? mean(values) : null];
        }),
      );
      return { run, switches, effects };
    });
    const switches = perRun.flatMap((r) => r.switches);
    const switchSummaries = [26, 51, 76].map((start, index) => {
      const group = perRun.map((r) => r.switches[index]);
      const changes = group.flatMap((s) => (s.initialChangePP === null ? [] : [s.initialChangePP]));
      const baselines = group.flatMap((s) => (s.baseline === null ? [] : [s.baseline]));
      const effects = Object.fromEntries(
        Object.keys(group[0]?.effects ?? {}).map((key) => {
          const values = new Map<number, number>();
          for (const r of perRun) {
            const value = r.switches[index].effects[key];
            if (value != null) values.set(r.run, value);
          }
          return [
            key,
            {
              runs: values.size,
              meanPP: values.size === orders.length ? mean([...values.values()]) : null,
              interval: samples ? interval(values, samples) : null,
            },
          ];
        }),
      );
      return {
        start,
        effects,
        meanBaseline: mean(baselines),
        eligible: changes.length,
        meanInitialChangePP: mean(changes),
        noDrop: group.filter((s) => s.noDrop).length,
        rightCensored: group.filter((s) => s.censored).length,
        recoveryIndices: group.flatMap((s) => (s.recoveredAt === null ? [] : [s.recoveredAt])),
      };
    });
    const effects = Object.fromEntries(
      Object.keys(perRun[0]?.effects ?? {}).map((key) => {
        const matched = new Map<number, number>();
        for (const r of perRun) if (r.effects[key] != null) matched.set(r.run, r.effects[key]!);
        return [
          key,
          {
            runs: matched.size,
            meanPP: matched.size === orders.length ? mean([...matched.values()]) : null,
            interval: samples ? interval(matched, samples) : null,
          },
        ];
      }),
    );
    return {
      arm,
      perRun,
      switchSummaries,
      effects,
      missing: switches.some((s) => !s.complete),
      noDrop: switches.filter((s) => s.noDrop).length,
      censored: switches.filter((s) => s.censored).length,
      undefinedBaseline: switches.filter((s) => !s.baseline).length,
    };
  });
}
// Called only on a complete matched collection. Never pool pilots with collection rows.
export function matched(rows: Outcome[], orders: Order[], budget: Budget, samples: number[][]) {
  const required: Arm[] = budget === 'equal_component' ? [...primary, 'D', 'F'] : [...primary, 'D'];
  const deltas = new Map<string, Map<number, number>>();
  const incomplete: number[] = [];
  const selected = rows.filter(ordinary);
  for (const { run, sequence } of orders) {
    const cohort = selected.filter((m) => m.run === run);
    const groups = required.map((arm) =>
      cohort.filter((m) => m.arm === arm).sort((a, b) => a.checkpoint - b.checkpoint || a.index - b.index),
    );
    if (
      cohort.length !== 400 * required.length ||
      groups.some(
        (g) =>
          g.length !== 400 ||
          new Set(g.map((m) => m.caseKey)).size !== 400 ||
          g.some(
            (m, i) =>
              m.sequence !== sequence ||
              m.checkpoint !== 1 + Math.floor(i / 4) ||
              m.index !== 1 + (i % 4) ||
              m.caseKey !== groups[0][i]?.caseKey,
          ),
      )
    ) {
      incomplete.push(run);
      continue;
    }
    const rates = Object.fromEntries(groups.map((g) => [g[0].arm, g.filter((m) => m.win).length / 400]));
    for (const [name, value] of Object.entries(contrasts(rates, budget))) {
      if (!deltas.has(name)) deltas.set(name, new Map());
      deltas.get(name)!.set(run, value);
    }
  }
  return {
    incomplete,
    estimates: Object.fromEntries(
      [...deltas].map(([name, v]) => [
        name,
        {
          primary: budget === 'equal_total' && name === 'hybridMinusGa',
          byRun: Object.fromEntries(v),
          intervalPP: incomplete.length ? null : interval(v, samples),
        },
      ]),
    ),
  };
}
