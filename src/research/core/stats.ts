import { SeededRNG } from '../../game/engine/rng';
import { CONTROLLER_IDS, type ExperimentConfig, type MatchRecord, type YearBattleRecord } from './types';

function rate(wins: number, total: number) {
  return { wins, total, rate: total ? wins / total : null };
}
export const primary = (m: MatchRecord) => m.complete && m.role === 'test' && m.branchId === 'adaptive';
export function rates(rows: MatchRecord[]) {
  const matches = rows.filter(primary);
  return {
    mwr: rate(matches.filter((m) => m.aiWonMatch).length, matches.length),
    ywr: [0, 1, 2, 3, 4].map((i) => {
      const reached = matches.filter((m) => m.yearResults[i] != null);
      return rate(reached.filter((m) => m.yearResults[i] === 'ai').length, reached.length);
    }),
  };
}
function percentile(xs: number[], p: number) {
  if (!xs.length) return null;
  const sorted = [...xs].sort((a, b) => a - b);
  const i = p * (xs.length - 1),
    k = Math.floor(i);
  return sorted[k] + (i - k) * (sorted[Math.ceil(i)] - sorted[k]);
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
export function recovery(pre: number[], post: number[]) {
  if (pre.length !== 5 || !post.length) return null;
  const baseline = mean(pre);
  if (!baseline) return null;
  const dropPP = 100 * (baseline - post[0]);
  let consecutive = 0;
  for (const [i, value] of post.entries()) {
    consecutive = value >= 0.9 * baseline ? consecutive + 1 : 0;
    if (consecutive === 3) return { baseline, dropPP, recovered: true, checkpoint: i + 1, censored: false };
  }
  return { baseline, dropPP, recovered: false, checkpoint: post.length, censored: true };
}
export function adaptation(rows: MatchRecord[], c: ExperimentConfig) {
  const groups = new Map<string, MatchRecord[]>();
  for (const m of rows)
    if (m.complete && m.role === 'test') {
      const k = [m.runIndex, m.controllerId, m.epoch, m.branchId].join('/');
      const g = groups.get(k) ?? [];
      g.push(m);
      groups.set(k, g);
    }
  const switches = [],
    differences = [];
  for (const run of new Set(rows.map((m) => m.runIndex)))
    for (const controller of c.controllers) {
      function get(epoch: number, branch = 'adaptive') {
        const g = groups.get([run, controller, epoch, branch].join('/')) ?? [];
        if (g.length !== c.evaluationMatchesPerEpoch || new Set(g.map((m) => m.caseKey)).size !== g.length) return;
        return {
          rate: mean(g.map((m) => Number(m.aiWonMatch))),
          keys: g
            .map((m) => m.caseKey)
            .sort()
            .join('|'),
        };
      }
      for (const { startEpoch: start, endEpoch: end } of c.switchingSchedule.slice(1)) {
        const pre = [],
          post = [];
        for (let e = start - 5; e < start; e++) {
          const x = get(e);
          if (x) pre.push(x.rate);
        }
        for (let e = start; e <= end; e++) {
          const a = get(e),
            f = get(e, 'frozen'),
            p = get(e, 'previous_history');
          if (!a) continue;
          post.push(a.rate);
          differences.push({
            run,
            controller,
            start,
            epoch: e,
            transfer: e === start,
            updating: a.rate,
            updatingPP: a.keys === f?.keys ? 100 * (a.rate - f.rate) : null,
            freshPP: a.keys === p?.keys ? 100 * (a.rate - p.rate) : null,
          });
        }
        const result = post.length === end - start + 1 ? recovery(pre, post) : null;
        switches.push({ run, controller, start, result });
      }
    }
  const eligible = switches.filter((s) => s.result);
  return {
    differences,
    switches,
    recovered: rate(eligible.filter((s) => s.result?.recovered).length, eligible.length),
  };
}
export function interval(runs: { run: number; sequence: number; value: number }[], seed: number) {
  const strata = new Map<number, number[]>();
  if (new Set(runs.map((x) => x.run)).size !== runs.length) throw Error('Duplicate run');
  for (const x of [...runs].sort((a, b) => a.run - b.run)) {
    const group = strata.get(x.sequence) ?? [];
    group.push(x.value);
    strata.set(x.sequence, group);
  }
  if (!runs.length || [...strata.values()].some((s) => s.length < 2)) return null;
  const rng = new SeededRNG(seed),
    samples = [];
  for (let i = 0; i < 10000; i++) {
    let sum = 0;
    for (const group of strata.values()) for (let j = 0; j < group.length; j++) sum += rng.pick(group);
    samples.push(sum / runs.length);
  }
  return {
    mean: mean(runs.map((x) => x.value)),
    lower: percentile(samples, 0.025),
    upper: percentile(samples, 0.975),
  };
}
export function inference(rows: MatchRecord[], c: ExperimentConfig) {
  const data = rows.filter(primary);
  if (
    c.experimentType === 'C_year_specific' ||
    c.experimentType === 'D_scalability' ||
    c.budget.design === 'unbounded'
  )
    return null;
  if (
    data.length !== 4 * c.independentRuns * c.epochsPerRun * c.evaluationMatchesPerEpoch ||
    new Set(data.map((x) => x.id)).size !== data.length ||
    data.some((m) => m.experimentId !== c.id)
  )
    return null;
  const paired: { run: number; sequence: number; r: number; g: number; p: number; b: number }[] = [];
  for (let run = 1; run <= c.independentRuns; run++) {
    const groups = CONTROLLER_IDS.map((id) => data.filter((x) => x.runIndex === run && x.controllerId === id));
    const keys = groups.map((g) =>
      g
        .map((x) => x.caseKey)
        .sort()
        .join('|'),
    );
    if (
      new Set(keys).size !== 1 ||
      groups.some(
        (g) =>
          new Set(g.map((x) => x.caseKey)).size !== c.epochsPerRun * c.evaluationMatchesPerEpoch ||
          new Set(g.map((x) => x.epoch + '/' + x.evalIndex)).size !== g.length ||
          g.some(
            (x) =>
              x.epoch < 1 ||
              x.epoch > c.epochsPerRun ||
              x.evalIndex < 1 ||
              x.evalIndex > c.evaluationMatchesPerEpoch,
          ),
      )
    )
      return null;
    const [r, g, p, b] = groups.map((x) => 100 * rates(x).mwr.rate!);
    paired.push({ run, sequence: (run - 1) % 8, r, g, p, b });
  }
  const contrast = (fn: (x: (typeof paired)[number]) => number) =>
    interval(
      paired.map((x) => ({ ...x, value: fn(x) })),
      c.baseSeed,
    );
  return c.budget.design === 'equal_component'
    ? { interactionPP: contrast((x) => x.b - x.g - x.p + x.r) }
    : { hybridMinusGaPP: contrast((x) => x.b - x.g), hybridMinusPsoPP: contrast((x) => x.b - x.p) };
}
export function deployments(rows: YearBattleRecord[]) {
  const groups = new Map<string, YearBattleRecord[]>();
  for (const b of rows)
    if (b.role === 'test' && b.branchId === 'adaptive') {
      const key = [b.runIndex, b.controllerId, b.block, b.armySizeCondition].join('/');
      const g = groups.get(key) ?? [];
      g.push(b);
      groups.set(key, g);
    }
  return [...groups].map(([key, g]) => {
    const ratio = (pos: boolean) =>
      new Set(
        g.map((b) =>
          b.aiFormation
            .map((u) => u.classId + u.tier + (pos ? '@' + u.q + ',' + u.r : ''))
            .sort()
            .join('|'),
        ),
      ).size / g.length;
    const times = g.flatMap((b) => b.decisionMs);
    return {
      key,
      n: g.length,
      composition: ratio(false),
      position: ratio(true),
      medianPrepMs: percentile(
        g.map((b) => b.preparationMs),
        0.5,
      ),
      p95PrepMs: percentile(g.map((b) => b.preparationMs), 0.95),
      medianCombatMs: percentile(g.map((b) => b.combatSimulationMs), 0.5),
      p95CombatMs: percentile(g.map((b) => b.combatSimulationMs), 0.95),
      medianDecisionMs: percentile(times, 0.5),
      p95DecisionMs: percentile(times, 0.95),
      decisions: times.length,
    };
  });
}

// Checkpoints arrive in run order. Release formations and individual timings
// after each block, retaining only the finished summaries for the dashboard.
export function blockCollector() {
  let current = '',
    pending: YearBattleRecord[] = [];
  const summaries: ReturnType<typeof deployments> = [];
  const flush = () => {
    summaries.push(...deployments(pending));
    pending = [];
  };
  return {
    add(rows: YearBattleRecord[]) {
      for (const b of rows) {
        if (b.role !== 'test' || b.branchId !== 'adaptive') continue;
        const key = [b.runIndex, b.block].join('/');
        if (key !== current) {
          flush();
          current = key;
        }
        const {
          runIndex,
          controllerId,
          block,
          armySizeCondition,
          role,
          branchId,
          aiFormation,
          preparationMs,
          decisionMs,
        } = b;
        pending.push({
          runIndex,
          controllerId,
          block,
          armySizeCondition,
          role,
          branchId,
          aiFormation,
          preparationMs,
          decisionMs,
        } as YearBattleRecord);
      }
    },
    finish() {
      flush();
      return summaries;
    },
  };
}
