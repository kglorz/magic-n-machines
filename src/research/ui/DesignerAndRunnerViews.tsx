import React from 'react';
import type { RunnerProgress } from '../runner/progress';
import { condition, terms } from './conditions';
import { duration, LiveCheckpoint } from './LiveCheckpoint';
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
import type { deployments } from '../core/stats';

export interface ActiveDataset {
  config: ExperimentConfig;
  stats: LiveRunnerStats;
  blocks?: ReturnType<typeof deployments>;
  matches: MatchRecord[];
  battles: YearBattleRecord[];
  gaGenerations: GAGenerationRecord[];
  psoIterations: PSOIterationRecord[];
  adaptationSnapshots: AdaptationEpochSnapshot[];
}

export const DesignerView: React.FC<{
  config: ExperimentConfig;
  customStrategies: readonly CustomOpponentStrategy[];
  onChange: (next: ExperimentConfig) => void;
  onSelectPreset: (type: ExperimentType) => void;
  onStartRun: () => void;
}> = ({ config, customStrategies, onChange, onSelectPreset, onStartRun }) => {
  const workload = estimateExperimentWorkload(config);
  const errors = validateExperimentConfig(config, [...customStrategies]);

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
          <p>
            {config.classification} · headless · {config.gaParams.populationSizeOverride} candidates ·{' '}
            {config.psoParams.swarmSizeOverride} particles · 32 validation calls inside each active cap
          </p>
          <p>{terms}</p>
          <p>Pilot and official sequences rotate by run. Editing protocol fields creates a custom design.</p>
          <p className="text-sm text-slate-400 mt-1">
            Choose the primary groups, search budgets and opponent schedule.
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
            <div key={i}>✖ {err.replace('WTC (default) diagnostic', 'default-weight test')}</div>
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
                <span>Checkpoints per Run</span>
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
                  <option value="SUMMARY">Summary with mandatory trial ledger</option>
                  <option value="STANDARD">Standard (Telemetry + Metrics)</option>
                  <option value="DETAILED">Detailed (Research Counters)</option>
                  <option value="FULL_TRACE">Full Trace (Replayable Snapshots)</option>
                </select>
              </label>
            </div>
          </div>

          <div className="border border-slate-800 bg-[#111827] p-4 space-y-4">
            <div className="text-sm font-medium text-slate-200">02. Primary groups</div>
            <div role="group" aria-label="Primary groups" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CONTROLLER_IDS.map((cid) => {
                const meta = CONTROLLER_META[cid];
                const group = condition(cid);
                const active = config.controllers.includes(cid);
                return (
                  <button
                    key={cid}
                    type="button"
                    aria-pressed={active}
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
                    <p className="text-xs text-slate-300 mt-1">
                      {group.formation === 'GA' ? 'GA formation' : 'Fixed formation'} · {group.combat}
                    </p>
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
                </select>
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>GA Mutation Rate</span>
                <input
                  type="number"
                  step="0.05"
                  min={0}
                  max={1}
                  value={config.gaParams.mutationRate}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      gaParams: { ...config.gaParams, mutationRate: Number(e.target.value) },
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
                      gaParams: { ...config.gaParams, crossoverRate: Number(e.target.value) },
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
                        psoParams: { ...config.psoParams, inertiaStart: Number(e.target.value) },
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
                        psoParams: { ...config.psoParams, inertiaEnd: Number(e.target.value) },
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
                        psoParams: { ...config.psoParams, cognitiveCoeff: Number(e.target.value) },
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
                        psoParams: { ...config.psoParams, socialCoeff: Number(e.target.value) },
                      })
                    }
                    className="w-1/2 bg-[#0B0F17] border border-slate-700 px-2 py-2 text-sm font-mono tabular-nums text-slate-200"
                  />
                </div>
              </label>

              <label className="block text-xs text-slate-400 space-y-1">
                <span>Held-out matches per checkpoint</span>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={config.evaluationMatchesPerEpoch}
                  onChange={(e) => onChange({ ...config, evaluationMatchesPerEpoch: Number(e.target.value) })}
                />
              </label>
              <label>
                Provisional Valor by Year
                <div>
                  {config.valor.map((v, i) => (
                    <input
                      className="w-12"
                      type="number"
                      min={0}
                      key={i}
                      value={v}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          valor: config.valor.map((x, j) => (j === i ? Number(e.target.value) : x)),
                        })
                      }
                    />
                  ))}
                </div>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={config.diagnostic}
                  onChange={(e) => onChange({ ...config, diagnostic: e.target.checked })}
                />{' '}
                Supplementary test · Use the Rule-based army with default tactical weights and no PSO.
              </label>
            </div>
          </div>

          {config.classification !== 'official' && (
            <div className="border border-slate-800 bg-[#111827] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-medium text-slate-200">04. Non-Stationary Switching Schedule</div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        switchingSchedule: buildDefaultSwitchingSchedule(config.epochsPerRun),
                      })
                    }
                    className="px-2.5 py-1 border border-slate-700 text-slate-300 hover:bg-slate-800"
                  >
                    Default
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        switchingSchedule: buildReversedSwitchingSchedule(config.epochsPerRun),
                      })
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
                      Checkpoints {block.startEpoch}–{block.endEpoch}
                    </div>
                    <select
                      value={block.strategyId}
                      onChange={(e) => {
                        const next = config.switchingSchedule.map((b, i) =>
                          i === idx ? { ...b, strategyId: e.target.value as OpponentStrategyId } : b,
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
                      {customStrategies.map((s) => (
                        <option key={s.id} value={'custom_' + s.id}>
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
                <dt className="text-slate-400">Maximum Optimization Battles</dt>
                <dd className="text-slate-200">{workload.estimatedOptimizationBattles.toLocaleString()}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-2">
                <dt className="text-slate-300">Maximum Total Simulations</dt>
                <dd className="text-cyan-400 font-semibold">
                  {workload.estimatedTotalSimulations.toLocaleString()}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Measure throughput and ZIP size on a pilot first.</dt>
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
  live: RunnerProgress | null;
  pending: 'pause' | 'stop' | null;
  visualBattle: { result: BattleResult; label: string } | null;
  onStart: () => void;
  onPauseToggle: () => void;
  onStop: () => void;
}> = ({ dataset, live, pending, visualBattle, onStart, onPauseToggle, onStop }) => {
  const { config, stats: saved } = dataset;
  const stats = live ? { ...live.stats, status: saved.status } : saved;
  const totalCheckpoints = Math.max(1, config.independentRuns * config.epochsPerRun);
  const progressPct = Math.min(100, (saved.completedEpochs / totalCheckpoints) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Experiment Runner</h2>
          <p className="text-xs font-mono text-slate-400 mt-1">
            Status: <span className="text-slate-200">{stats.status}</span> · Run {stats.currentRun}/
            {stats.totalRuns} · Checkpoint {stats.currentEpoch}/{stats.totalEpochs} · Year {stats.currentYear}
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
                disabled={!!pending}
                onClick={onPauseToggle}
                className="px-4 py-2 text-xs font-medium border border-amber-600 text-amber-300 hover:bg-amber-950/50 whitespace-nowrap"
              >
                {stats.status === 'paused' ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                disabled={pending === 'stop'}
                onClick={onStop}
                className="px-4 py-2 text-xs font-medium border border-rose-700 text-rose-300 hover:bg-rose-950/50 whitespace-nowrap"
              >
                Stop at last saved checkpoint
              </button>
            </>
          )}
        </div>
      </div>

      <div className="border border-slate-800 bg-[#111827] p-4 space-y-2">
        <div className="flex justify-between text-xs font-mono tabular-nums text-slate-300">
          <span>Overall checkpoint progress · saved</span>
          <span>
            {saved.completedEpochs} / {totalCheckpoints} ({progressPct.toFixed(1)}%)
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Saved checkpoints"
          aria-valuenow={saved.completedEpochs}
          aria-valuemax={totalCheckpoints}
          className="h-3 bg-[#0B0F17] border border-slate-800"
        >
          <div className="h-full bg-teal-500 transition-all duration-150" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      {pending && (
        <p role="status" className="text-xs text-amber-300">
          {pending === 'pause' ? 'Pause' : 'Stop'} requested. Waiting for the current Year or save to finish.
        </p>
      )}
      {live && <LiveCheckpoint live={live} tests={config.evaluationMatchesPerEpoch} />}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-4 gap-3">
        {[
          ['Total Sims', stats.totalSimulatedBattles.toLocaleString()],
          ['GA Search Sims', stats.gaTrainingSimulations.toLocaleString()],
          ['PSO Search Sims', stats.psoTrainingSimulations.toLocaleString()],
          ['Validation Sims', stats.validationSimulations.toLocaleString()],
          ['Year Battles', stats.completedYearBattles.toLocaleString()],
          ['Throughput', `${stats.simulationsPerSecond.toFixed(1)} /s`],
          ['Active Time', duration(stats.elapsedMs)],
          [
            'Estimated Time Left',
            stats.estimatedRemainingMs !== null
              ? '≈ ' + duration(stats.estimatedRemainingMs)
              : stats.status === 'completed'
                ? '00:00:00'
                : live && !saved.completedEpochs
                  ? 'After first save'
                  : '—',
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
        <h2 className="text-xl font-semibold text-slate-100">Engine and protocol smoke checks</h2>
        <p className="text-sm text-slate-400 mt-1">
          Execute automated sanity checks for seed determinism, hex/Valor legality, budget enforcement, and
          statistical accuracy.
        </p>
      </div>
      <button
        type="button"
        onClick={onRunChecks}
        disabled={running}
        className="px-4 py-2 text-xs font-medium bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white whitespace-nowrap"
      >
        {running ? 'Running Checks...' : 'Run smoke checks'}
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
