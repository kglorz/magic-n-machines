import { arms, budgets, check, plan, primary, terms, type Arm, type Manifest } from './design';
import { YEAR_SCHEDULE } from '../../game/engine/economy';
import rules from './kit/rules.json';
import type { Match, Part } from './runner';
import { adaptation, draws, interval, matched, ordinary, quantile, rates, ratio } from './stats';

function breakdown(rows: Match[], field: 'block' | 'strategy' | 'roster' | 'run') {
  const groups = new Map<string, Match[]>();
  for (const m of rows) {
    const key = String(m[field]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(m);
  }
  return Object.fromEntries([...groups].map(([k, group]) => [k, rates(group)]));
}
// A paired case is addressed by its external slot, independent of the row ID.
// Unreached Years add no constraint. All shared Years must have identical inputs.
export function pairedPartition(part: Part) {
  const pairs = new Map<string, string>();
  const keys = new Set<string>();
  const slots = new Set(
    part.matches.map((row) => [row.budget, row.arm, row.role, row.branch, row.index].join('/')),
  );
  if (slots.size !== part.matches.length) return false;
  for (const budget of budgets)
    for (const slot of plan(budget, part.checkpoint)) {
      if (!slots.delete([budget, slot.arm, slot.role, slot.branch, slot.index].join('/'))) return false;
    }
  if (slots.size) return false;
  for (const row of part.matches) {
    const slot = row.role + '/' + row.index;
    if (!pairs.has(slot)) {
      if (keys.has(row.caseKey)) return false;
      keys.add(row.caseKey);
      pairs.set(slot, row.caseKey);
    }
    if (row.run !== part.run || row.checkpoint !== part.checkpoint || row.caseKey !== pairs.get(slot))
      return false;
    for (const y of row.years) {
      const key = slot + '/' + y.year;
      const value = JSON.stringify([row.profile, y.playerFormation, y.seed, y.preparationSeed]);
      if (pairs.has(key) && pairs.get(key) !== value) return false;
      pairs.set(key, value);
    }
  }
  return true;
}
function summarize(rows: Match[], arm: Arm, samples?: number[][]) {
  const armRows = rows.filter((m) => m.arm === arm);
  const byRun = breakdown(armRows, 'run');
  const winRates = new Map(
    Object.entries(byRun).flatMap(([id, r]) => (r.rate === null ? [] : [[Number(id), r.rate] as const])),
  );
  return {
    arm,
    ...arms[arm],
    ...rates(armRows),
    byRun,
    runRateInterval: samples ? interval(winRates, samples) : null,
    byBlock: breakdown(armRows, 'block'),
    byRoster: breakdown(armRows, 'roster'),
    byStrategy: breakdown(armRows, 'strategy'),
  };
}
export function report(parts: Part[], m: Manifest) {
  check(
    parts.every((p) => p.study === m.namespace),
    'Mixed pilot and collection data',
  );
  const matches = parts.flatMap((p) => p.matches);
  const ids = new Set(matches.map((r) => r.id));
  check(ids.size === matches.length, 'Duplicate record');
  const years = matches.flatMap((r) => r.years);
  const searches = years.flatMap((y) => y.searches);
  const calls = years.length + searches.reduce((a, s) => a + s.consumed, 0);
  const elapsedMs = parts.reduce((a, p) => a + p.elapsedMs, 0);
  const paired = parts.every(
    (p) =>
      m.orders[p.run - 1]?.run === p.run &&
      m.checkpoints.includes(p.checkpoint) &&
      p.matches.every((r) => r.sequence === m.orders[p.run - 1].sequence) &&
      pairedPartition(p),
  );
  const complete =
    paired &&
    m.orders.length === 32 &&
    parts.length === 3200 &&
    new Set(parts.map((p) => p.run + '/' + p.checkpoint)).size === 3200 &&
    budgets.every((budget, i) => matches.filter((r) => r.budget === budget).length === m.expected[i].total);
  const samples = !m.excluded && !m.blockers.length && complete ? draws(m.orders, m.namespace) : undefined;
  const estimates = budgets.map((budget) => {
    const rows = matches.filter((r) => r.budget === budget);
    const tests = rows.filter(ordinary);
    const reserved = rows.filter((r) => r.role === 'reserve');
    const diagnostics: Arm[] = budget === 'equal_total' ? ['D'] : ['D', 'F'];
    const main = primary.map((a) => summarize(tests, a, samples));
    const reserve = primary.map((a) => summarize(reserved, a, samples));
    const diagnostic = diagnostics.map((a) => summarize(tests, a, samples));
    const flags: string[] = [];
    const screened = rows.reduce((n, row) => n + row.years.reduce((v, y) => v + y.screened.length, 0), 0);
    if (screened)
      flags.push(
        screened +
          ' training pool entries matched reserve signatures and were excluded. Unseen-roster claim withheld.',
      );
    if (!paired) flags.push('Missing or mismatched external pair.');
    if (!complete) flags.push('Incomplete main collection. Matched estimates withheld.');
    if (m.excluded) flags.push('Excluded development pilot. Reserve panel uses mock fixtures.');
    if ([...main, ...diagnostic, ...reserve].some((a) => a.saturated)) flags.push('Saturated arm or panel.');
    if ([...main, ...diagnostic, ...reserve].some((a) => a.years.some((y) => !y.reached)))
      flags.push('Missing Year denominators.');
    if (reserve.some((a) => a.n !== 512)) flags.push('Incomplete reserve pairs.');
    const effects = samples ? matched(rows, m.orders, budget, samples) : null;
    if (effects?.incomplete.length) flags.push('Unpaired runs.');
    const switches = adaptation(rows, m.orders, samples).map((a) => ({ ...a, ...arms[a.arm] }));
    if (switches.some((a) => a.missing)) flags.push('Incomplete adaptation windows.');
    if (switches.some((a) => a.undefinedBaseline)) flags.push('Zero or missing baseline.');
    if (
      (effects && Object.values(effects.estimates).some((e) => e.intervalPP?.degenerate)) ||
      [...main, ...diagnostic, ...reserve].some((a) => a.runRateInterval?.degenerate) ||
      switches.some((a) => Object.values(a.effects).some((e) => e.interval?.degenerate))
    )
      flags.push('Degenerate bootstrap interval.');
    return {
      budget,
      flags,
      screeningExclusions: screened,
      main,
      diagnostic,
      reserve,
      estimatesPP: effects,
      adaptation: switches,
      observations: rows.filter((r) => r.role === 'observation').length,
      extraControls: rows.filter((r) => r.branch !== 'updating').length,
      records: rows.length,
    };
  });
  const seconds = elapsedMs / 1000;
  return {
    terms,
    classification: m.excluded ? 'Excluded development pilot' : 'Proposed design',
    primaryEndpoint:
      'Equal total GA–PSO minus GA only in percentage points. Secondary endpoints are exploratory.',
    inferenceEnabled: !!samples,
    paired,
    unseenRosterClaim: false,
    contrasts: {
      hybridMinusGa: 'H − G',
      hybridMinusPso: 'H − P',
      defaultMinusBasic: 'D − R',
      psoMinusDefault: 'P − D',
      hybridMinusGaDefault: 'H − F',
      tuningInteraction: '(H − F) − (P − D)',
      controllerPackageInteraction: 'Broader controller-package interaction (H − G) − (P − R)',
    },
    screeningExclusions: years.reduce((n, y) => n + y.screened.length, 0),
    matches: matches.length,
    years: years.length,
    calls,
    elapsedMs,
    simulationsPerWorkerSecond: ratio(calls, seconds),
    matchesPerWorkerSecond: ratio(matches.length, seconds),
    validation: searches.reduce((n, s) => n + s.validation, 0),
    mirrored: searches.reduce((n, s) => n + s.mirrored, 0),
    abandoned: searches.filter((s) => s.abandoned).length,
    cacheHits: searches.reduce((n, s) => n + s.cacheHits, 0),
    costs: (['ga', 'pso'] as const).map((stage) => {
      const rows = searches.filter((s) => s.stage === stage);
      return {
        stage,
        searches: rows.length,
        allowed: rows.reduce((n, s) => n + s.allowed, 0),
        consumed: rows.reduce((n, s) => n + s.consumed, 0),
        validation: rows.reduce((n, s) => n + s.validation, 0),
        trialMs: rows.reduce((n, s) => n + s.trialMs, 0),
      };
    }),
    estimates,
  };
}

// Reconstruct the forbidden signatures independently from the roster rules,
// without resolving or playing a single reserve case.
export function auditPanels(parts: Part[], mock: boolean) {
  const forbidden = YEAR_SCHEDULE.map(({ spaceCap }) => {
    const signatures = new Set<string>();
    for (const [id, [, prefix]] of Object.entries(rules.rosters))
      if (id.endsWith('X')) {
        signatures.add(
          [...prefix.slice(0, spaceCap)]
            .map((code) => rules.classes[code as keyof typeof rules.classes])
            .sort()
            .join('/'),
        );
      }
    if (mock) signatures.add(Array(spaceCap).fill('mage').join('/'));
    return signatures;
  });
  let screened = 0;
  for (const part of parts)
    for (const m of part.matches)
      for (const y of m.years) {
        const blocked = forbidden[y.year - 1];
        const external = y.playerFormation
          .map((u) => u.classId)
          .sort()
          .join('/');
        check(blocked.has(external) === (m.role === 'reserve'), 'Unexpected external reserve overlap');
        for (const candidate of y.screened) {
          check(blocked.has(candidate.split('/').slice(1).join('/')), 'Incorrect training pool exclusion');
          screened++;
        }
        for (const search of y.searches)
          for (const entry of search.rosters) {
            check(
              !blocked.has(entry.split('/').slice(1).join('/')),
              'Reserve overlap in recorded optimizer inputs',
            );
          }
      }
  return screened;
}

// Independent pass from terminal Year winners. Do not trust the stored score or
// win bit, primary selectors, denominators or the study's counting helpers.
export function independentCheck(summary: ReturnType<typeof report>, parts: Part[]) {
  const all = parts.flatMap((p) => p.matches);
  check(summary.paired, 'Incomplete or mismatched pairings');
  check(
    auditPanels(parts, summary.classification === 'Excluded development pilot') ===
      summary.screeningExclusions,
    'Screening count discrepancy',
  );
  let calls = 0,
    years = 0,
    validation = 0,
    mirrored = 0;
  for (const row of all) {
    let ai = 0,
      player = 0;
    for (const y of row.years) {
      check(ai < 3 && player < 3, 'Unreached Year present');
      if (y.winner === 'ai') ai++;
      else if (y.winner === 'player') player++;
      else throw Error('Unknown winner');
      years++;
      calls++;
      for (const s of y.searches) {
        calls += s.consumed;
        validation += s.validation;
        mirrored += s.mirrored;
      }
    }
    check(
      (ai === 3 || player === 3) && row.score === ai + '-' + player && row.win === (ai === 3),
      'Score discrepancy',
    );
  }
  check(validation === summary.validation && mirrored === summary.mirrored, 'Trial ledger discrepancy');
  check(
    calls === summary.calls && years === summary.years && all.length === summary.matches,
    'Accounting discrepancy',
  );
  for (const table of summary.estimates) {
    const rows = all.filter((m) => m.budget === table.budget);
    check(rows.length === table.records, 'Budget count discrepancy');
    for (const section of ['main', 'diagnostic', 'reserve'] as const)
      for (const output of table[section]) {
        const selected = rows.filter(
          (m) =>
            m.branch === 'updating' &&
            m.arm === output.arm &&
            m.role === (section === 'reserve' ? 'reserve' : 'test'),
        );
        const wins = selected.filter((r) => r.years.at(-1)?.winner === 'ai').length;
        check(
          output.n === selected.length &&
            wins === output.wins &&
            output.rate === (output.n ? wins / output.n : null) &&
            output.sweeps ===
              selected.filter((r) => r.years.length === 3 && r.years[2].winner === 'ai').length,
          'Independent summary mismatch',
        );
        for (const [key, count] of Object.entries(output.scorelines)) {
          check(
            count === selected.filter((r) => r.score === key).length,
            'Independent scoreline discrepancy',
          );
        }
        for (const y of output.years) {
          const reached = selected.flatMap((m) => m.years.filter((b) => b.year === y.year));
          const n = reached.filter((r) => r.winner === 'ai').length;
          check(
            y.reachRate === (selected.length ? reached.length / selected.length : null) &&
              reached.length === y.reached &&
              y.wins === n &&
              y.winRate === (reached.length ? n / reached.length : null),
            'Independent Year discrepancy',
          );
        }
      }
  }
}
export function projection(parts: Part[], m: Manifest, bytes: number) {
  const rows = parts.flatMap((p) => p.matches);
  const total = m.expected.reduce((s, n) => s + n.total, 0);
  const ms = parts.reduce((n, p) => n + p.elapsedMs, 0);
  return {
    matches: total,
    workerHours: ratio(ms * total, rows.length * 3600000),
    wallHours: ratio(ms * total, rows.length * 3600000 * m.runtime.concurrency),
    diskBytes: ratio(bytes * total, rows.length),
    medianYearMs: quantile(
      rows.flatMap((r) => r.years.map((y) => y.combatMs + y.preparationMs)),
      0.5,
    ),
    p95YearMs: quantile(
      rows.flatMap((r) => r.years.map((y) => y.combatMs + y.preparationMs)),
      0.95,
    ),
  };
}
