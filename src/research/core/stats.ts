import { SeededRNG } from '../../game/engine/rng';
import type {
  AdaptationEpochSnapshot,
  ControllerConfigId,
  MatchRecord,
  RecoveryThresholdConfig,
  YearBattleRecord,
} from './types';

export interface DescriptiveStats {
  n: number;
  mean: number;
  sd: number;
  median: number;
  q1: number;
  q3: number;
  iqr: number;
  min: number;
  max: number;
  ciLow: number;
  ciHigh: number;
}

export interface PairwiseComparison {
  a: ControllerConfigId;
  b: ControllerConfigId;
  meanDiff: number;
  uStatistic: number;
  pValueRaw: number;
  pValueHolm: number;
  significant: boolean;
  cliffsDelta: number;
  effectMagnitude: 'negligible' | 'small' | 'medium' | 'large';
}

export interface AdaptationSummary {
  controllerId: ControllerConfigId;
  meanAdaptationGain: number;
  meanNewInfoGain: number;
  immediateSwitchDrop: number;
  recoveryEpochs: number | null;
  postSwitchMeanAdaptive: number;
  postSwitchMeanFrozen: number;
  postSwitchMeanPrevHistory: number;
}

function quantile(sorted: readonly number[], p: number): number {
  if (!sorted.length) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// Abramowitz & Stegun 7.1.26 error function approximation (max error ~1.5e-7)
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const poly =
    t *
    (0.254829592 +
      t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return sign * (1 - poly * Math.exp(-ax * ax));
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

export function bootstrapMeanCI(
  values: readonly number[],
  resamples = 2000,
  confidenceLevel: 0.9 | 0.95 | 0.99 = 0.95,
  seed = 1337
): { low: number; high: number } {
  if (!values.length) return { low: 0, high: 0 };
  if (values.length === 1) return { low: values[0], high: values[0] };
  const n = values.length;
  const rng = new SeededRNG(seed);
  const means = new Array<number>(resamples);
  for (let b = 0; b < resamples; b++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += values[rng.int(0, n)];
    }
    means[b] = sum / n;
  }
  means.sort((a, b) => a - b);
  const alpha = 1 - confidenceLevel;
  return {
    low: quantile(means, alpha / 2),
    high: quantile(means, 1 - alpha / 2),
  };
}

export function summarizeValues(
  values: readonly number[],
  options: { resamples?: number; confidenceLevel?: 0.9 | 0.95 | 0.99; seed?: number } = {}
): DescriptiveStats {
  if (!values.length) {
    return { n: 0, mean: 0, sd: 0, median: 0, q1: 0, q3: 0, iqr: 0, min: 0, max: 0, ciLow: 0, ciHigh: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((s, v) => s + v, 0) / n;
  const variance = n > 1 ? sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  const q1 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const q3 = quantile(sorted, 0.75);
  const ci = bootstrapMeanCI(
    values,
    options.resamples ?? 2000,
    options.confidenceLevel ?? 0.95,
    options.seed ?? 9101
  );
  return {
    n,
    mean,
    sd,
    median,
    q1,
    q3,
    iqr: q3 - q1,
    min: sorted[0],
    max: sorted[n - 1],
    ciLow: ci.low,
    ciHigh: ci.high,
  };
}

export function cliffsDelta(a: readonly number[], b: readonly number[]): {
  delta: number;
  magnitude: PairwiseComparison['effectMagnitude'];
} {
  if (!a.length || !b.length) return { delta: 0, magnitude: 'negligible' };
  let gt = 0;
  let lt = 0;
  for (const x of a) {
    for (const y of b) {
      if (x > y) gt++;
      else if (x < y) lt++;
    }
  }
  const delta = (gt - lt) / (a.length * b.length);
  const abs = Math.abs(delta);
  const magnitude =
    abs < 0.147 ? 'negligible' : abs < 0.33 ? 'small' : abs < 0.474 ? 'medium' : 'large';
  return { delta, magnitude };
}

export function mannWhitneyU(a: readonly number[], b: readonly number[]): { u: number; pValue: number } {
  const n1 = a.length;
  const n2 = b.length;
  if (!n1 || !n2) return { u: 0, pValue: 1 };

  const combined: Array<{ v: number; group: 0 | 1 }> = [
    ...a.map((v) => ({ v, group: 0 as const })),
    ...b.map((v) => ({ v, group: 1 as const })),
  ].sort((x, y) => x.v - y.v);

  const N = n1 + n2;
  let r1 = 0;
  let tieCorrection = 0;
  let i = 0;
  while (i < N) {
    let j = i + 1;
    while (j < N && combined[j].v === combined[i].v) j++;
    const count = j - i;
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) {
      if (combined[k].group === 0) r1 += avgRank;
    }
    if (count > 1) {
      tieCorrection += count ** 3 - count;
    }
    i = j;
  }

  const u1 = r1 - (n1 * (n1 + 1)) / 2;
  const u2 = n1 * n2 - u1;
  const u = Math.min(u1, u2);
  const meanU = (n1 * n2) / 2;
  const varTerm = (n1 * n2) / 12 * (N + 1 - tieCorrection / Math.max(1, N * (N - 1)));
  if (varTerm <= 1e-12) return { u, pValue: 1 };

  const continuity = Math.max(0, Math.abs(u1 - meanU) - 0.5);
  const z = continuity / Math.sqrt(varTerm);
  const pValue = Math.min(1, Math.max(0, 2 * (1 - normalCdf(z))));
  return { u, pValue };
}

export function holmBonferroni(pValues: readonly number[]): number[] {
  const indexed = pValues.map((p, index) => ({ p, index })).sort((a, b) => a.p - b.p);
  const m = indexed.length;
  const adjusted = new Array<number>(m);
  let runningMax = 0;
  for (let i = 0; i < m; i++) {
    const val = Math.min(1, indexed[i].p * (m - i));
    runningMax = Math.max(runningMax, val);
    adjusted[indexed[i].index] = runningMax;
  }
  return adjusted;
}

export function compareControllerMetrics(
  samplesByController: Partial<Record<ControllerConfigId, number[]>>,
  alpha = 0.05
): PairwiseComparison[] {
  const controllers = Object.keys(samplesByController) as ControllerConfigId[];
  const rawPairs: Array<{
    a: ControllerConfigId;
    b: ControllerConfigId;
    meanDiff: number;
    u: number;
    p: number;
    delta: number;
    magnitude: PairwiseComparison['effectMagnitude'];
  }> = [];

  for (let i = 0; i < controllers.length; i++) {
    for (let j = i + 1; j < controllers.length; j++) {
      const aId = controllers[i];
      const bId = controllers[j];
      const aVals = samplesByController[aId] ?? [];
      const bVals = samplesByController[bId] ?? [];
      const meanA = aVals.reduce((s, v) => s + v, 0) / Math.max(1, aVals.length);
      const meanB = bVals.reduce((s, v) => s + v, 0) / Math.max(1, bVals.length);
      const { u, pValue } = mannWhitneyU(aVals, bVals);
      const { delta, magnitude } = cliffsDelta(aVals, bVals);
      rawPairs.push({
        a: aId,
        b: bId,
        meanDiff: meanA - meanB,
        u,
        p: pValue,
        delta,
        magnitude,
      });
    }
  }

  const adjusted = holmBonferroni(rawPairs.map((pair) => pair.p));
  return rawPairs.map((pair, idx) => ({
    a: pair.a,
    b: pair.b,
    meanDiff: pair.meanDiff,
    uStatistic: pair.u,
    pValueRaw: pair.p,
    pValueHolm: adjusted[idx],
    significant: adjusted[idx] < alpha,
    cliffsDelta: pair.delta,
    effectMagnitude: pair.magnitude,
  }));
}

export function runWinRatesFromRecords(
  matches: readonly MatchRecord[],
  battles: readonly YearBattleRecord[],
  controllerId: ControllerConfigId
): number[] {
  if (matches.length) {
    const byRun = new Map<number, { wins: number; total: number }>();
    for (const m of matches) {
      if (m.controllerId !== controllerId || m.branchId !== 'adaptive') continue;
      const cur = byRun.get(m.runIndex) ?? { wins: 0, total: 0 };
      cur.total++;
      if (m.aiWonMatch) cur.wins++;
      byRun.set(m.runIndex, cur);
    }
    if (byRun.size) {
      return [...byRun.entries()].sort((a, b) => a[0] - b[0]).map(([, s]) => s.wins / s.total);
    }
  }
  const byRun = new Map<number, { wins: number; total: number }>();
  for (const b of battles) {
    if (b.controllerId !== controllerId || b.branchId !== 'adaptive') continue;
    if (b.battleKind === 'observation') continue;
    const cur = byRun.get(b.runIndex) ?? { wins: 0, total: 0 };
    cur.total++;
    if (b.aiWon) cur.wins++;
    byRun.set(b.runIndex, cur);
  }
  return [...byRun.entries()].sort((a, b) => a[0] - b[0]).map(([, s]) => s.wins / Math.max(1, s.total));
}

export function computeAdaptationSummary(
  snapshots: readonly AdaptationEpochSnapshot[],
  controllerId: ControllerConfigId,
  threshold: RecoveryThresholdConfig
): AdaptationSummary {
  const rows = snapshots.filter((s) => s.controllerId === controllerId);
  if (!rows.length) {
    return {
      controllerId,
      meanAdaptationGain: 0,
      meanNewInfoGain: 0,
      immediateSwitchDrop: 0,
      recoveryEpochs: null,
      postSwitchMeanAdaptive: 0,
      postSwitchMeanFrozen: 0,
      postSwitchMeanPrevHistory: 0,
    };
  }

  // Average trajectories across runs by epoch
  const byEpoch = new Map<number, { ad: number[]; fr: number[]; ph: number[]; isSwitch: boolean }>();
  for (const r of rows) {
    const bucket = byEpoch.get(r.epoch) ?? { ad: [], fr: [], ph: [], isSwitch: false };
    bucket.ad.push(r.adaptiveWinRate);
    bucket.fr.push(r.frozenWinRate);
    bucket.ph.push(r.previousHistoryWinRate);
    if (r.isSwitchPoint) bucket.isSwitch = true;
    byEpoch.set(r.epoch, bucket);
  }

  const series = [...byEpoch.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([epoch, v]) => ({
      epoch,
      adaptive: v.ad.reduce((s, x) => s + x, 0) / v.ad.length,
      frozen: v.fr.reduce((s, x) => s + x, 0) / v.fr.length,
      prevHistory: v.ph.reduce((s, x) => s + x, 0) / v.ph.length,
      isSwitch: v.isSwitch,
    }));

  const firstSwitchIdx = series.findIndex((pt, idx) => idx > 0 && pt.isSwitch);
  const postRows = firstSwitchIdx >= 0 ? series.slice(firstSwitchIdx) : series;

  const meanAd = postRows.reduce((s, r) => s + r.adaptive, 0) / postRows.length;
  const meanFr = postRows.reduce((s, r) => s + r.frozen, 0) / postRows.length;
  const meanPh = postRows.reduce((s, r) => s + r.prevHistory, 0) / postRows.length;

  let immediateDrop = 0;
  let recoveryEpochs: number | null = null;
  if (firstSwitchIdx > 0) {
    const preSlice = series.slice(Math.max(0, firstSwitchIdx - threshold.rollingWindowSize), firstSwitchIdx);
    const preMean = preSlice.reduce((s, r) => s + r.adaptive, 0) / Math.max(1, preSlice.length);
    const switchMean = postRows.slice(0, Math.min(2, postRows.length)).reduce((s, r) => s + r.adaptive, 0) /
      Math.min(2, postRows.length);
    immediateDrop = preMean - switchMean;

    const target = preMean * threshold.targetFractionOfPreSwitch;
    let streak = 0;
    for (let i = 0; i < postRows.length; i++) {
      const wStart = Math.max(0, i - threshold.rollingWindowSize + 1);
      const windowSlice = postRows.slice(wStart, i + 1);
      const roll = windowSlice.reduce((s, r) => s + r.adaptive, 0) / windowSlice.length;
      if (roll >= target) {
        streak++;
        if (streak >= threshold.consecutiveWindows) {
          recoveryEpochs = i + 1;
          break;
        }
      } else {
        streak = 0;
      }
    }
  }

  return {
    controllerId,
    meanAdaptationGain: meanAd - meanFr,
    meanNewInfoGain: meanAd - meanPh,
    immediateSwitchDrop: immediateDrop,
    recoveryEpochs,
    postSwitchMeanAdaptive: meanAd,
    postSwitchMeanFrozen: meanFr,
    postSwitchMeanPrevHistory: meanPh,
  };
}
