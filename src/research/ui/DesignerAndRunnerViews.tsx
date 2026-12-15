import React from 'react';
import type { BattleResult, Difficulty } from '../../game/engine/types';
import { getDefaultSettings } from '../../game/engine/persistence';
import { HexBoardCanvas } from '../../game/components/HexBoardCanvas';
import {
  buildBudgetAllocation,
  buildCounterbalancedSwitchingSchedule,
  buildDefaultSwitchingSchedule,
  buildReversedSwitchingSchedule,
  createExperimentPreset,
  estimateExperimentWorkload,
  validateExperimentConfig,
} from '../core/presets';
import { runWinRatesFromRecords, summarizeValues } from '../core/stats';
import {
  buildAdaptationCsv,
  buildBattlesCsv,
  buildGAGenerationsCsv,
  buildMatchesCsv,
  buildPSOIterationsCsv,
  exportBundleZip,
  triggerFileDownload,
  type ExperimentBundle,
} from '../core/storage';
import {
  CONTROLLER_IDS,
  CONTROLLER_META,
  type AdaptationEpochSnapshot,
  type BudgetDesignId,
  type ControllerConfigId,
  type CustomOpponentStrategy,
  type ExperimentConfig,
  type ExperimentType,
  type GAGenerationRecord,
  type LiveRunnerStats,
  type MatchRecord,
  type OpponentStrategyId,
  type PSOIterationRecord,
  type ResearchPageId,
  type ValidationCheckResult,
  type YearBattleRecord,
} from '../core/types';
import { BUILT_IN_OPPONENT_STRATEGIES } from '../opponents/strategies';
import { BarComparisonChart, LineSeriesChart } from './ResearchCharts';

export interface ActiveDataset {
  config: ExperimentConfig;
  stats: LiveRunnerStats;
  matches: MatchRecord[];
  battles: YearBattleRecord[];
  gaGenerations: GAGenerationRecord[];
  psoIterations: PSOIterationRecord[];
  adaptationSnapshots: AdaptationEpochSnapshot[];
}

export const OverviewView: React.FC<{
  dataset: ActiveDataset;
  onNavigate: (page: ResearchPageId) => void;
  onSelectPreset: (type: ExperimentType) => void;
  onStartRun: () => void;
}> = ({ dataset, onNavigate, onSelectPreset, onStartRun }) => {
  const { config, stats, matches, battles } = dataset;

  const controllerStats = CONTROLLER_IDS.filter((id) => config.controllers.includes(id)).map((cid) => {
    const rates = runWinRatesFromRecords(matches, battles, cid);
    const summary = summarizeValues(rates, {
      resamples: Math.min(2000, config.bootstrapResamples),
      confidenceLevel: config.confidenceLevel,
    });
    return {
      cid,
      meta: CONTROLLER_META[cid],
      summary,
      sampleCount: rates.length,
    };
  });

  const epochSeries = CONTROLLER_IDS.filter((id) => config.controllers.includes(id)).map((cid) => {
    const byEpoch = new Map<number, { wins: number; total: number }>();
    if (matches.length) {
      for (const m of matches) {
        if (m.controllerId !== cid || m.branchId !== 'adaptive') continue;
        const cur = byEpoch.get(m.epoch) ?? { wins: 0, total: 0 };
        cur.total++;
        if (m.aiWonMatch) cur.wins++;
        byEpoch.set(m.epoch, cur);
      }
    } else {
      for (const b of battles) {
        if (b.controllerId !== cid || b.branchId !== 'adaptive' || b.battleKind === 'observation') continue;
        const cur = byEpoch.get(b.epoch) ?? { wins: 0, total: 0 };
        cur.total++;
        if (b.aiWon) cur.wins++;
        byEpoch.set(b.epoch, cur);
      }
    }
    const pts = [...byEpoch.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([epoch, v]) => ({ x: epoch, y: v.wins / Math.max(1, v.total) }));
    return {
      id: cid,
      label: CONTROLLER_META[cid].label,
      color: CONTROLLER_META[cid].color,
      dash: CONTROLLER_META[cid].dash,
      points: pts,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">{config.name}</h2>
          <p className="text-sm text-slate-400 mt-1 max-w-3xl">{config.description}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('designer')}
            className="px-3 py-2 text-xs font-medium border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Configure Protocol
          </button>
          <button
            type="button"
            onClick={() => {
              onStartRun();
              onNavigate('runner');
            }}
            disabled={stats.status === 'running'}
            className="px-4 py-2 text-xs font-medium bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white transition-colors whitespace-nowrap"
          >
            {stats.status === 'running' ? 'Running...' : 'Run Experiment'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Runs Completed</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-slate-100 mt-1">
            {stats.completedRuns} / {config.independentRuns}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
            Epochs: {stats.completedEpochs} / {config.independentRuns * config.epochsPerRun}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Total Combat Simulations</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-slate-100 mt-1">
            {stats.totalSimulatedBattles.toLocaleString()}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
            Year battles: {stats.completedYearBattles.toLocaleString()} · Matches: {stats.completedMatches.toLocaleString()}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Simulation Throughput</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-cyan-400 mt-1">
            {stats.simulationsPerSecond.toFixed(1)} <span className="text-xs text-slate-400 font-normal">sims/s</span>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
            Elapsed: {(stats.elapsedMs / 1000).toFixed(1)}s
          </div>
        </div>
        <div className="border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Best Controller Mean Win Rate</div>
          {controllerStats.some((c) => c.sampleCount > 0) ? (
            (() => {
              const top = [...controllerStats]
                .filter((c) => c.sampleCount > 0)
                .sort((a, b) => b.summary.mean - a.summary.mean)[0];
              return (
                <>
                  <div className="text-2xl font-mono tabular-nums font-semibold text-slate-100 mt-1">
                    {(top.summary.mean * 100).toFixed(1)}%
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    {top.meta.label} · n={top.sampleCount} runs
                  </div>
                </>
              );
            })()
          ) : (
            <>
              <div className="text-2xl font-mono tabular-nums font-semibold text-slate-500 mt-1">—</div>
              <div className="text-xs text-slate-500 mt-1">Awaiting execution</div>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BarComparisonChart
          title="Mean AI Win Rate Across Independent Runs (95% Bootstrap CI)"
          items={controllerStats.map((c) => ({
            label: c.meta.label,
            value: c.summary.mean,
            ciLow: c.summary.ciLow,
            ciHigh: c.summary.ciHigh,
            color: c.meta.color,
            subtitle: `n=${c.sampleCount}`,
          }))}
        />
        <LineSeriesChart
          title="Epoch-by-Epoch Win Rate Trajectory"
          xLabel="Epoch"
          yLabel="Win Rate"
          yMin={0}
          yMax={1}
          formatY={(v) => `${(v * 100).toFixed(0)}%`}
          series={epochSeries}
          switchEpochs={
            config.experimentType === 'B_adaptive' || config.experimentType === 'pilot'
              ? config.switchingSchedule.slice(1).map((b) => b.startEpoch)
              : []
          }
        />
      </div>

      <div className="border border-slate-800 bg-[#111827] p-4">
        <div className="text-sm font-medium text-slate-200 mb-3">Quick Load Experimental Preset</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {(
            [
              ['pilot', 'Pilot Verification', '2 runs × 8 epochs'],
              ['A_competitive', 'Exp A: Competitive', '32 runs × 100 epochs'],
              ['B_adaptive', 'Exp B: Adaptive', 'Switch schedule · 3 branches'],
              ['C_year_specific', 'Exp C: Year-Specific', 'Isolated Years 1–5'],
              ['D_scalability', 'Exp D: Scalability', '3v3 · 5v5 · 7v7 timing'],
            ] as const
          ).map(([type, title, sub]) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                onSelectPreset(type);
                onNavigate('designer');
              }}
              className={`text-left p-3 border transition-colors ${
                config.experimentType === type
                  ? 'border-teal-500 bg-slate-900'
                  : 'border-slate-800 bg-[#0B0F17] hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-medium text-slate-200">{title}</div>
              <div className="text-xs font-mono text-slate-500 mt-1">{sub}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const DesignerView: React.FC<{
  config: ExperimentConfig;
  customStrategies: readonly CustomOpponentStrategy[];
  onChange: (next: ExperimentConfig) => void;
  onSelectPreset: (type: ExperimentType) => void;
  onStartRun: () => void;
}> = ({ config, customStrategies, onChange, onSelectPreset, onStartRun }) => {
  const workload = estimateExperimentWorkload(config);
  const errors = validateExperimentConfig(config);

  const toggleController = (id: ControllerConfigId) => {
    const exists = config.controllers.includes(id);
    const next = exists ? config.controllers.filter((c) => c !== id) : [...config.controllers, id];
    onChange({ ...config, controllers: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Experiment Designer</h2>
          <p className="text-sm text-slate-400 mt-1">
            Configure experimental protocol, controller ablations, evaluation budgets, and opponent schedules.
          </p>
        </div>
        <button
          type="button"
          disabled={errors.length > 0}
          onClick={onStartRun}
          className="px-4 py-2 text-xs font-medium bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white transition-colors whitespace-nowrap"
        >
          Launch Experiment
        </button>
      </div>

      {errors.length > 0 && (
        <div className="border border-rose-700 bg-rose-950/40 p-3 text-xs text-rose-200 space-y-1">
          {errors.map((err, i) => (
            <div key={i}>✖ {err}</div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="border border-slate-800 bg-[#111827] p-4 space-y-4">
            <div className="text-sm font-medium text-slate-200">01. Protocol &amp; Sample Size</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs text-slate-400 space-y-1">
                <span>Experiment Preset</span>
                <select
                  value={config.experimentType}
                  onChange={(e) => onSelectPreset(e.target.value as ExperimentType)}
                  className="w-full bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm text-slate-200"
                >
                  <option value="pilot">Pilot Pipeline Verification</option>
                  <option value="A_competitive">Experiment A — Competitive Effectiveness</option>
                  <option value="B_adaptive">Experiment B — Adaptive Performance</option>
                  <option value="C_year_specific">Experiment C — Year-Specific Performance</option>
                  <option value="D_scalability">Experiment D — Computational Scalability</option>
                  <option value="custom">Custom Experimental Protocol</option>
                </select>
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>Difficulty Level</span>
                <select
                  value={config.difficulty}
                  onChange={(e) => onChange({ ...config, difficulty: e.target.value as Difficulty })}
                  className="w-full bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm text-slate-200"
                >
                  <option value="easy">Easy</option>
                  <option value="normal">Normal</option>
                  <option value="hard">Hard</option>
                </select>
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>Independent Runs</span>
                <input
                  type="number"
                  min={1}
                  max={256}
                  value={config.independentRuns}
                  onChange={(e) =>
                    onChange({ ...config, independentRuns: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm font-mono tabular-nums text-slate-200"
                />
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>Epochs per Run</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={config.epochsPerRun}
                  onChange={(e) => {
                    const epochs = Math.max(1, Number(e.target.value) || 1);
                    onChange({
                      ...config,
                      epochsPerRun: epochs,
                      switchingSchedule: buildDefaultSwitchingSchedule(epochs),
                    });
                  }}
                  className="w-full bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm font-mono tabular-nums text-slate-200"
                />
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>Base Seed</span>
                <input
                  type="number"
                  value={config.baseSeed}
                  onChange={(e) => onChange({ ...config, baseSeed: Math.floor(Number(e.target.value) || 0) })}
                  className="w-full bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm font-mono tabular-nums text-slate-200"
                />
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>Logging Detail</span>
                <select
                  value={config.loggingLevel}
                  onChange={(e) =>
                    onChange({ ...config, loggingLevel: e.target.value as ExperimentConfig['loggingLevel'] })
                  }
                  className="w-full bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm text-slate-200"
                >
                  <option value="SUMMARY">Summary (Compact)</option>
                  <option value="STANDARD">Standard (Telemetry + Metrics)</option>
                  <option value="DETAILED">Detailed (Research Counters)</option>
                  <option value="FULL_TRACE">Full Trace (Replayable Snapshots)</option>
                </select>
              </label>
            </div>
          </div>

          <div className="border border-slate-800 bg-[#111827] p-4 space-y-4">
            <div className="text-sm font-medium text-slate-200">02. Controller Ablations</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CONTROLLER_IDS.map((cid) => {
                const meta = CONTROLLER_META[cid];
                const active = config.controllers.includes(cid);
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => toggleController(cid)}
                    className={`text-left p-3 border transition-colors ${
                      active ? 'border-slate-500 bg-slate-900' : 'border-slate-800 bg-[#0B0F17] opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium" style={{ color: meta.color }}>
                        {meta.label}
                      </span>
                      <span className="font-mono text-xs text-slate-400">{active ? 'Included' : 'Excluded'}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{meta.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border border-slate-800 bg-[#111827] p-4 space-y-4">
            <div className="text-sm font-medium text-slate-200">03. Budget Fairness &amp; Hyperparameters</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block text-xs text-slate-400 space-y-1">
                <span>Budget Design</span>
                <select
                  value={config.budget.design}
                  onChange={(e) =>
                    onChange({ ...config, budget: buildBudgetAllocation(e.target.value as BudgetDesignId) })
                  }
                  className="w-full bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm text-slate-200"
                >
                  <option value="equal_total">Equal Total Budget (512)</option>
                  <option value="equal_component">Equal Component Budget (256 each)</option>
                  <option value="unbounded">Unbounded Component Caps (512 each)</option>
                </select>
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>GA Mutation Rate</span>
                <input
                  type="number"
                  step="0.05"
                  min={0.05}
                  max={1}
                  value={config.gaParams.mutationRate}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      gaParams: { ...config.gaParams, mutationRate: Number(e.target.value) || 0.7 },
                    })
                  }
                  className="w-full bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm font-mono tabular-nums text-slate-200"
                />
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>GA Crossover Rate</span>
                <input
                  type="number"
                  step="0.05"
                  min={0}
                  max={1}
                  value={config.gaParams.crossoverRate}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      gaParams: { ...config.gaParams, crossoverRate: Number(e.target.value) || 0.75 },
                    })
                  }
                  className="w-full bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm font-mono tabular-nums text-slate-200"
                />
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>PSO Inertia Start → End</span>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.02"
                    value={config.psoParams.inertiaStart}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        psoParams: { ...config.psoParams, inertiaStart: Number(e.target.value) || 0.86 },
                      })
                    }
                    className="w-1/2 bg-[#0B0F17] border border-slate-700 px-2 py-2 text-sm font-mono tabular-nums text-slate-200"
                  />
                  <input
                    type="number"
                    step="0.02"
                    value={config.psoParams.inertiaEnd}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        psoParams: { ...config.psoParams, inertiaEnd: Number(e.target.value) || 0.44 },
                      })
                    }
                    className="w-1/2 bg-[#0B0F17] border border-slate-700 px-2 py-2 text-sm font-mono tabular-nums text-slate-200"
                  />
                </div>
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>PSO c1 (Cognitive) / c2 (Social)</span>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.1"
                    value={config.psoParams.cognitiveCoeff}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        psoParams: { ...config.psoParams, cognitiveCoeff: Number(e.target.value) || 1.5 },
                      })
                    }
                    className="w-1/2 bg-[#0B0F17] border border-slate-700 px-2 py-2 text-sm font-mono tabular-nums text-slate-200"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={config.psoParams.socialCoeff}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        psoParams: { ...config.psoParams, socialCoeff: Number(e.target.value) || 1.5 },
                      })
                    }
                    className="w-1/2 bg-[#0B0F17] border border-slate-700 px-2 py-2 text-sm font-mono tabular-nums text-slate-200"
                  />
                </div>
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>Primary Opponent Strategy</span>
                <select
                  value={config.opponentStrategy}
                  onChange={(e) =>
                    onChange({ ...config, opponentStrategy: e.target.value as OpponentStrategyId })
                  }
                  className="w-full bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm text-slate-200"
                >
                  {BUILT_IN_OPPONENT_STRATEGIES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                  {customStrategies.map((c) => (
                    <option key={c.id} value={`custom_${c.id}`}>
                      Custom: {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {(config.experimentType === 'B_adaptive' || config.experimentType === 'pilot') && (
            <div className="border border-slate-800 bg-[#111827] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-medium text-slate-200">04. Non-Stationary Switching Schedule</div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ ...config, switchingSchedule: buildDefaultSwitchingSchedule(config.epochsPerRun) })
                    }
                    className="px-2.5 py-1 border border-slate-700 text-slate-300 hover:bg-slate-800"
                  >
                    Default
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ ...config, switchingSchedule: buildReversedSwitchingSchedule(config.epochsPerRun) })
                    }
                    className="px-2.5 py-1 border border-slate-700 text-slate-300 hover:bg-slate-800"
                  >
                    Reversed
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        switchingSchedule: buildCounterbalancedSwitchingSchedule(config.epochsPerRun, 1),
                      })
                    }
                    className="px-2.5 py-1 border border-slate-700 text-slate-300 hover:bg-slate-800"
                  >
                    Counterbalanced
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {config.switchingSchedule.map((block, idx) => (
                  <div key={idx} className="border border-slate-800 bg-[#0B0F17] p-3 space-y-2">
                    <div className="text-xs font-mono text-slate-400">
                      Epochs {block.startEpoch}–{block.endEpoch}
                    </div>
                    <select
                      value={block.strategyId}
                      onChange={(e) => {
                        const next = config.switchingSchedule.map((b, i) =>
                          i === idx ? { ...b, strategyId: e.target.value as OpponentStrategyId } : b
                        );
                        onChange({ ...config, switchingSchedule: next });
                      }}
                      className="w-full bg-[#111827] border border-slate-700 px-2 py-1.5 text-xs text-slate-200"
                    >
                      {BUILT_IN_OPPONENT_STRATEGIES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="border border-slate-800 bg-[#111827] p-4 space-y-3">
            <div className="text-sm font-medium text-slate-200">Workload Estimator</div>
            <dl className="space-y-2 text-xs font-mono tabular-nums">
              <div className="flex justify-between">
                <dt className="text-slate-400">Matches</dt>
                <dd className="text-slate-200">{workload.totalMatches.toLocaleString()}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Gameplay Battles</dt>
                <dd className="text-slate-200">
                  {workload.minGameplayBattles.toLocaleString()}–{workload.maxGameplayBattles.toLocaleString()}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Est. Optimization Battles</dt>
                <dd className="text-slate-200">{workload.estimatedOptimizationBattles.toLocaleString()}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-2">
                <dt className="text-slate-300">Est. Total Simulations</dt>
                <dd className="text-cyan-400 font-semibold">{workload.estimatedTotalSimulations.toLocaleString()}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Est. Storage</dt>
                <dd className="text-slate-200">{(workload.estimatedStorageKb / 1024).toFixed(2)} MB</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Est. Runtime @ 400 sims/s</dt>
                <dd className="text-slate-200">{workload.estimatedSecondsAtThroughput(400)}s</dd>
              </div>
            </dl>
          </div>

          <div className="border border-slate-800 bg-[#111827] p-4 space-y-2">
            <div className="text-sm font-medium text-slate-200">Research Objective</div>
            <p className="text-xs text-slate-400 leading-relaxed">{config.researchObjective}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export const RunnerView: React.FC<{
  dataset: ActiveDataset;
  visualBattle: { result: BattleResult; label: string } | null;
  onStart: () => void;
  onPauseToggle: () => void;
  onStop: () => void;
}> = ({ dataset, visualBattle, onStart, onPauseToggle, onStop }) => {
  const { config, stats } = dataset;
  const totalEpochs = Math.max(1, config.independentRuns * config.epochsPerRun);
  const progressPct = Math.min(100, (stats.completedEpochs / totalEpochs) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Experiment Runner</h2>
          <p className="text-xs font-mono text-slate-400 mt-1">
            Status: <span className="text-slate-200">{stats.status}</span> · Run {stats.currentRun}/{stats.totalRuns} · Epoch{' '}
            {stats.currentEpoch}/{stats.totalEpochs} · Year {stats.currentYear}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {stats.status !== 'running' && stats.status !== 'paused' && (
            <button
              type="button"
              onClick={onStart}
              className="px-4 py-2 text-xs font-medium bg-teal-600 hover:bg-teal-500 text-white whitespace-nowrap"
            >
              Start Run
            </button>
          )}
          {(stats.status === 'running' || stats.status === 'paused') && (
            <>
              <button
                type="button"
                onClick={onPauseToggle}
                className="px-4 py-2 text-xs font-medium border border-amber-600 text-amber-300 hover:bg-amber-950/50 whitespace-nowrap"
              >
                {stats.status === 'paused' ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={onStop}
                className="px-4 py-2 text-xs font-medium border border-rose-700 text-rose-300 hover:bg-rose-950/50 whitespace-nowrap"
              >
                Stop &amp; Save Checkpoint
              </button>
            </>
          )}
        </div>
      </div>

      <div className="border border-slate-800 bg-[#111827] p-4 space-y-2">
        <div className="flex justify-between text-xs font-mono tabular-nums text-slate-300">
          <span>Overall Epoch Progress</span>
          <span>
            {stats.completedEpochs} / {totalEpochs} ({progressPct.toFixed(1)}%)
          </span>
        </div>
        <div className="h-3 bg-[#0B0F17] border border-slate-800">
          <div className="h-full bg-teal-500 transition-all duration-150" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ['Total Sims', stats.totalSimulatedBattles.toLocaleString()],
          ['GA Search Sims', stats.gaTrainingSimulations.toLocaleString()],
          ['PSO Search Sims', stats.psoTrainingSimulations.toLocaleString()],
          ['Validation Sims', stats.validationSimulations.toLocaleString()],
          ['Throughput', `${stats.simulationsPerSecond.toFixed(1)} /s`],
          [
            'ETA',
            stats.estimatedRemainingMs !== null ? `${Math.ceil(stats.estimatedRemainingMs / 1000)}s` : '—',
          ],
        ].map(([k, v]) => (
          <div key={k} className="border border-slate-800 bg-[#111827] p-3">
            <div className="text-xs text-slate-400">{k}</div>
            <div className="text-lg font-mono tabular-nums text-slate-100 mt-1">{v}</div>
          </div>
        ))}
      </div>

      {visualBattle && visualBattle.result.snapshots && visualBattle.result.snapshots.length > 0 && (
        <div className="border border-slate-800 bg-[#111827] p-4 space-y-2">
          <div className="text-xs font-mono text-slate-300">Live Battle Preview — {visualBattle.label}</div>
          <div className="h-[340px]">
            <HexBoardCanvas
              phase="BATTLE"
              playerFormation={[]}
              aiFormation={[]}
              lastKnownAiFormation={[]}
              showLastAiOverlay={false}
              battleSnapshot={visualBattle.result.snapshots[visualBattle.result.snapshots.length - 1]}
              selectedUnitId={null}
              armedBenchClass={null}
              benchDragPointerId={null}
              warningUnitIds={new Set()}
              settings={getDefaultSettings()}
              playerFaction="magic"
              onPlaceNewUnit={() => {}}
              onMoveUnit={() => {}}
              onSelectUnit={() => {}}
              onRecallUnit={() => {}}
              onHoverUnit={() => {}}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const ValidationView: React.FC<{
  results: ValidationCheckResult[];
  running: boolean;
  onRunChecks: () => void;
}> = ({ results, running, onRunChecks }) => (
  <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
      <div>
        <h2 className="text-xl font-semibold text-slate-100">Engine &amp; Protocol Verification</h2>
        <p className="text-sm text-slate-400 mt-1">
          Execute automated sanity checks for seed determinism, hex/Valor legality, budget enforcement, and statistical accuracy.
        </p>
      </div>
      <button
        type="button"
        onClick={onRunChecks}
        disabled={running}
        className="px-4 py-2 text-xs font-medium bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white whitespace-nowrap"
      >
        {running ? 'Running Checks...' : 'Run Verification Suite'}
      </button>
    </div>

    <div className="border border-slate-800 bg-[#111827] overflow-x-auto">
      <table className="w-full text-left text-xs border-collapse">
        <thead>
          <tr className="border-b border-slate-800 text-slate-400">
            <th className="py-2.5 px-4 font-medium">Category</th>
            <th className="py-2.5 px-4 font-medium">Check</th>
            <th className="py-2.5 px-4 font-medium">Status</th>
            <th className="py-2.5 px-4 font-medium">Details</th>
            <th className="py-2.5 px-4 font-medium text-right">Time</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/80">
          {results.map((r) => (
            <tr key={r.id} className="hover:bg-slate-900/50">
              <td className="py-2.5 px-4 font-mono text-slate-400">{r.category}</td>
              <td className="py-2.5 px-4 text-slate-200">{r.name}</td>
              <td className="py-2.5 px-4 font-mono">
                <span
                  className={
                    r.status === 'Passed'
                      ? 'text-emerald-400'
                      : r.status === 'Failed'
                        ? 'text-rose-400'
                        : 'text-slate-500'
                  }
                >
                  {r.status === 'Passed' ? '● Passed' : r.status === 'Failed' ? '✖ Failed' : '○ Pending'}
                </span>
              </td>
              <td className="py-2.5 px-4 font-mono text-slate-300">{r.details}</td>
              <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-400">
                {r.durationMs !== undefined ? `${r.durationMs.toFixed(1)} ms` : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

export const HistoryView: React.FC<{
  bundles: ExperimentBundle[];
  activeId: string;
  onLoad: (bundle: ExperimentBundle) => void;
  onResume: (bundle: ExperimentBundle) => void;
  onDelete: (id: string) => void;
}> = ({ bundles, activeId, onLoad, onResume, onDelete }) => (
  <div className="space-y-6">
    <div className="border-b border-slate-800 pb-4">
      <h2 className="text-xl font-semibold text-slate-100">Experiment History &amp; Checkpoints</h2>
      <p className="text-sm text-slate-400 mt-1">
        Stored runs persisted in browser IndexedDB. Load any prior run for analysis or resume paused checkpoints.
      </p>
    </div>
    <div className="border border-slate-800 bg-[#111827] overflow-x-auto">
      <table className="w-full text-left text-xs border-collapse">
        <thead>
          <tr className="border-b border-slate-800 text-slate-400">
            <th className="py-2.5 px-4 font-medium">Experiment</th>
            <th className="py-2.5 px-4 font-medium">Type</th>
            <th className="py-2.5 px-4 font-medium">Status</th>
            <th className="py-2.5 px-4 font-medium text-right">Runs</th>
            <th className="py-2.5 px-4 font-medium text-right">Sims</th>
            <th className="py-2.5 px-4 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/80">
          {bundles.length === 0 ? (
            <tr>
              <td colSpan={6} className="py-8 text-center text-slate-500">
                No saved experiments yet. Completed or stopped runs are archived here automatically.
              </td>
            </tr>
          ) : (
            bundles.map((b) => (
              <tr
                key={b.experiment.id}
                className={b.experiment.id === activeId ? 'bg-slate-900/70' : 'hover:bg-slate-900/40'}
              >
                <td className="py-2.5 px-4 text-slate-200">
                  <div>{b.experiment.config.name}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {new Date(b.experiment.createdAt).toLocaleString()}
                  </div>
                </td>
                <td className="py-2.5 px-4 font-mono text-slate-400">{b.experiment.config.experimentType}</td>
                <td className="py-2.5 px-4 font-mono text-slate-300">{b.experiment.status}</td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                  {b.experiment.stats.completedRuns}/{b.experiment.config.independentRuns}
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                  {b.experiment.stats.totalSimulatedBattles.toLocaleString()}
                </td>
                <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onLoad(b)}
                    className="px-2.5 py-1 border border-slate-700 text-slate-200 hover:bg-slate-800"
                  >
                    Load
                  </button>
                  {b.checkpoint && (
                    <button
                      type="button"
                      onClick={() => onResume(b)}
                      className="px-2.5 py-1 border border-teal-700 text-teal-300 hover:bg-teal-950/50"
                    >
                      Resume
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(b.experiment.id)}
                    className="px-2.5 py-1 border border-rose-900 text-rose-400 hover:bg-rose-950/40"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  </div>
);

export const ExportView: React.FC<{
  dataset: ActiveDataset;
}> = ({ dataset }) => {
  const bundle: ExperimentBundle = {
    experiment: {
      id: dataset.config.id,
      config: dataset.config,
      status: dataset.stats.status === 'idle' ? 'draft' : dataset.stats.status === 'paused' ? 'paused' : dataset.stats.status,
      createdAt: dataset.config.createdAt,
      engineVersion: 1,
      battlefieldVersion: 1,
      tacticalPolicyVersion: 1,
      systemInfo: {
        userAgent: navigator.userAgent,
        hardwareConcurrency: navigator.hardwareConcurrency || 4,
        executionMode: dataset.config.executionMode,
        backend: 'typescript-parity',
      },
      stats: dataset.stats,
    },
    matches: dataset.matches,
    battles: dataset.battles,
    gaGenerations: dataset.gaGenerations,
    psoIterations: dataset.psoIterations,
    adaptationSnapshots: dataset.adaptationSnapshots,
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-semibold text-slate-100">Export Research Data</h2>
        <p className="text-sm text-slate-400 mt-1">
          Download structured JSON or CSV datasets for external R/Python statistical pipelines.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          {
            label: 'Complete ZIP Archive',
            desc: 'All JSON metadata + 5 CSV tables bundled together.',
            count: `${dataset.matches.length + dataset.battles.length} records`,
            onDownload: async () => {
              const blob = await exportBundleZip(bundle);
              triggerFileDownload(`${dataset.config.id}.zip`, blob);
            },
          },
          {
            label: 'Full JSON Bundle',
            desc: 'Nested experiment config, matches, battles, and traces.',
            count: `${dataset.battles.length} battles`,
            onDownload: () =>
              triggerFileDownload(
                `${dataset.config.id}.json`,
                JSON.stringify(bundle, null, 2),
                'application/json'
              ),
          },
          {
            label: 'Matches CSV',
            desc: 'Bo5 match score codes, winners, and total search budgets.',
            count: `${dataset.matches.length} rows`,
            onDownload: () =>
              triggerFileDownload(`${dataset.config.id}_matches.csv`, buildMatchesCsv(dataset.matches), 'text/csv'),
          },
          {
            label: 'Year Battles CSV',
            desc: 'Per-Year HP margins, timings, Valor spent, and outcomes.',
            count: `${dataset.battles.length} rows`,
            onDownload: () =>
              triggerFileDownload(`${dataset.config.id}_battles.csv`, buildBattlesCsv(dataset.battles), 'text/csv'),
          },
          {
            label: 'GA Generations CSV',
            desc: 'Fitness distributions, diversity, and repaired counts.',
            count: `${dataset.gaGenerations.length} rows`,
            onDownload: () =>
              triggerFileDownload(
                `${dataset.config.id}_ga.csv`,
                buildGAGenerationsCsv(dataset.gaGenerations),
                'text/csv'
              ),
          },
          {
            label: 'PSO Iterations & Adaptation CSV',
            desc: 'Swarm trajectories and branch win-rate snapshots.',
            count: `${dataset.psoIterations.length + dataset.adaptationSnapshots.length} rows`,
            onDownload: () => {
              triggerFileDownload(
                `${dataset.config.id}_pso.csv`,
                buildPSOIterationsCsv(dataset.psoIterations),
                'text/csv'
              );
              if (dataset.adaptationSnapshots.length) {
                triggerFileDownload(
                  `${dataset.config.id}_adaptation.csv`,
                  buildAdaptationCsv(dataset.adaptationSnapshots),
                  'text/csv'
                );
              }
            },
          },
        ].map((item) => (
          <div key={item.label} className="border border-slate-800 bg-[#111827] p-4 flex flex-col justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-200">{item.label}</div>
              <div className="text-xs text-slate-400 mt-1">{item.desc}</div>
              <div className="text-xs font-mono text-slate-500 mt-2">{item.count}</div>
            </div>
            <button
              type="button"
              onClick={item.onDownload}
              className="w-full py-2 text-xs font-medium border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors"
            >
              Download
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
