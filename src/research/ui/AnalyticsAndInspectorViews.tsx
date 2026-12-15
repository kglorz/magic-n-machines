import React, { useMemo, useState } from 'react';
import { UNIT_CLASS_IDS } from '../../game/engine/classes';
import { runBattleSimulation } from '../../game/engine/simulator';
import type { BattleResult, UnitClassId } from '../../game/engine/types';
import { getDefaultSettings } from '../../game/engine/persistence';
import { HexBoardCanvas } from '../../game/components/HexBoardCanvas';
import {
  compareControllerMetrics,
  computeAdaptationSummary,
  runWinRatesFromRecords,
  summarizeValues,
} from '../core/stats';
import {
  CONTROLLER_IDS,
  CONTROLLER_META,
  type ControllerConfigId,
  type MatchScoreCode,
  type YearBattleRecord,
} from '../core/types';
import { getOpponentStrategyName } from '../opponents/strategies';
import type { ActiveDataset } from './DesignerAndRunnerViews';
import { BarComparisonChart, HexFormationSvg, LineSeriesChart } from './ResearchCharts';

const SCORE_CODES: readonly MatchScoreCode[] = ['3-0', '3-1', '3-2', '2-3', '1-3', '0-3'];

export const MatchAnalyticsView: React.FC<{ dataset: ActiveDataset }> = ({ dataset }) => {
  const { config, matches, battles } = dataset;
  const activeControllers = CONTROLLER_IDS.filter((c) => config.controllers.includes(c));

  const yearCurves = activeControllers.map((cid) => {
    const pts = [1, 2, 3, 4, 5].map((year) => {
      const rows = battles.filter(
        (b) => b.controllerId === cid && b.branchId === 'adaptive' && b.year === year && b.battleKind !== 'observation'
      );
      const wr = rows.length ? rows.filter((b) => b.aiWon).length / rows.length : 0;
      return { x: year, y: wr };
    });
    return {
      id: cid,
      label: CONTROLLER_META[cid].label,
      color: CONTROLLER_META[cid].color,
      dash: CONTROLLER_META[cid].dash,
      points: battles.some((b) => b.controllerId === cid) ? pts : [],
    };
  });

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-semibold text-slate-100">Match &amp; Year Progression Analytics</h2>
        <p className="text-sm text-slate-400 mt-1">
          Best-of-5 score distribution, Year 1–5 survival/win curves, and Valor/Sudden Death summaries.
        </p>
      </div>

      <LineSeriesChart
        title="AI Win Rate by Campaign Year (1–5)"
        xLabel="Year"
        yLabel="Win Rate"
        yMin={0}
        yMax={1}
        formatY={(v) => `${(v * 100).toFixed(0)}%`}
        series={yearCurves}
      />

      <div className="border border-slate-800 bg-[#111827] overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-800 text-sm font-medium text-slate-200">
          Best-of-5 Score Distribution
        </div>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-2.5 px-4 font-medium">Controller</th>
              {SCORE_CODES.map((code) => (
                <th key={code} className="py-2.5 px-3 font-mono text-right">
                  {code}
                </th>
              ))}
              <th className="py-2.5 px-4 font-mono text-right">Sudden Death Rate</th>
              <th className="py-2.5 px-4 font-mono text-right">Avg AI HP Rem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {activeControllers.map((cid) => {
              const cMatches = matches.filter((m) => m.controllerId === cid && m.branchId === 'adaptive');
              const cBattles = battles.filter((b) => b.controllerId === cid && b.branchId === 'adaptive');
              const sdRate = cBattles.length
                ? cBattles.filter((b) => b.enteredSuddenDeath).length / cBattles.length
                : 0;
              const hpRem = cBattles.length
                ? cBattles.reduce((s, b) => s + b.aiRemainingHpPct, 0) / cBattles.length
                : 0;
              return (
                <tr key={cid} className="hover:bg-slate-900/50">
                  <td className="py-2.5 px-4 font-medium" style={{ color: CONTROLLER_META[cid].color }}>
                    {CONTROLLER_META[cid].label}
                  </td>
                  {SCORE_CODES.map((code) => (
                    <td key={code} className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-300">
                      {cMatches.filter((m) => m.scoreCode === code).length}
                    </td>
                  ))}
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                    {(sdRate * 100).toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                    {(hpRem * 100).toFixed(1)}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AdaptationView: React.FC<{ dataset: ActiveDataset }> = ({ dataset }) => {
  const { config, adaptationSnapshots } = dataset;
  const activeControllers = CONTROLLER_IDS.filter((c) => config.controllers.includes(c));
  const [focusController, setFocusController] = useState<ControllerConfigId>(
    activeControllers.includes('ga_pso') ? 'ga_pso' : activeControllers[0] ?? 'ga_pso'
  );

  const byEpoch = new Map<number, { ad: number[]; fr: number[]; ph: number[] }>();
  for (const s of adaptationSnapshots) {
    if (s.controllerId !== focusController) continue;
    const b = byEpoch.get(s.epoch) ?? { ad: [], fr: [], ph: [] };
    b.ad.push(s.adaptiveWinRate);
    b.fr.push(s.frozenWinRate);
    b.ph.push(s.previousHistoryWinRate);
    byEpoch.set(s.epoch, b);
  }
  const sortedEpochs = [...byEpoch.entries()].sort((a, b) => a[0] - b[0]);

  const series = [
    {
      id: 'adaptive',
      label: 'Adaptive (Online Learning)',
      color: '#14B8A6',
      points: sortedEpochs.map(([e, v]) => ({ x: e, y: v.ad.reduce((s, x) => s + x, 0) / v.ad.length })),
    },
    {
      id: 'frozen',
      label: 'Frozen Policy (Lower Control)',
      color: '#F59E0B',
      dash: '6 3',
      points: sortedEpochs.map(([e, v]) => ({ x: e, y: v.fr.reduce((s, x) => s + x, 0) / v.fr.length })),
    },
    {
      id: 'prev_hist',
      label: 'Previous-History Only',
      color: '#94A3B8',
      dash: '2 3',
      points: sortedEpochs.map(([e, v]) => ({ x: e, y: v.ph.reduce((s, x) => s + x, 0) / v.ph.length })),
    },
  ];

  const summaries = activeControllers.map((cid) =>
    computeAdaptationSummary(adaptationSnapshots, cid, config.recoveryThreshold)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Non-Stationary Adaptation Curves</h2>
          <p className="text-sm text-slate-400 mt-1">
            Compare Adaptive vs. Frozen vs. Previous-History branches across opponent strategy shifts.
          </p>
        </div>
        <div className="flex items-center gap-1 bg-[#111827] border border-slate-800 p-1">
          {activeControllers.map((cid) => (
            <button
              key={cid}
              type="button"
              onClick={() => setFocusController(cid)}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                focusController === cid ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {CONTROLLER_META[cid].shortLabel}
            </button>
          ))}
        </div>
      </div>

      <LineSeriesChart
        title={`${CONTROLLER_META[focusController].label} — Branch Win Rate Across Epochs`}
        xLabel="Epoch"
        yLabel="Win Rate"
        yMin={0}
        yMax={1}
        formatY={(v) => `${(v * 100).toFixed(0)}%`}
        series={series}
        switchEpochs={config.switchingSchedule.slice(1).map((b) => b.startEpoch)}
      />

      <div className="border border-slate-800 bg-[#111827] overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-2.5 px-4 font-medium">Controller</th>
              <th className="py-2.5 px-4 font-mono text-right">Adaptive Post-Switch</th>
              <th className="py-2.5 px-4 font-mono text-right">Frozen Control</th>
              <th className="py-2.5 px-4 font-mono text-right">Adaptation Gain</th>
              <th className="py-2.5 px-4 font-mono text-right">New-Info Gain</th>
              <th className="py-2.5 px-4 font-mono text-right">Switch Drop</th>
              <th className="py-2.5 px-4 font-mono text-right">Recovery Latency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {summaries.map((s) => (
              <tr key={s.controllerId} className="hover:bg-slate-900/50">
                <td className="py-2.5 px-4 font-medium" style={{ color: CONTROLLER_META[s.controllerId].color }}>
                  {CONTROLLER_META[s.controllerId].label}
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-200">
                  {(s.postSwitchMeanAdaptive * 100).toFixed(1)}%
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-400">
                  {(s.postSwitchMeanFrozen * 100).toFixed(1)}%
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-teal-400">
                  {s.meanAdaptationGain >= 0 ? '+' : ''}
                  {(s.meanAdaptationGain * 100).toFixed(1)}%
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-cyan-400">
                  {s.meanNewInfoGain >= 0 ? '+' : ''}
                  {(s.meanNewInfoGain * 100).toFixed(1)}%
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-amber-400">
                  {(s.immediateSwitchDrop * 100).toFixed(1)}%
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                  {s.recoveryEpochs !== null ? `${s.recoveryEpochs} ep` : 'Not recovered'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const GAAnalyticsView: React.FC<{ dataset: ActiveDataset }> = ({ dataset }) => {
  const { gaGenerations } = dataset;
  const byGen = new Map<number, { best: number[]; mean: number[]; compDiv: number[]; formDiv: number[] }>();
  for (const g of gaGenerations) {
    const cur = byGen.get(g.generation) ?? { best: [], mean: [], compDiv: [], formDiv: [] };
    cur.best.push(g.bestFitness);
    cur.mean.push(g.meanFitness);
    cur.compDiv.push(g.compositionDiversity);
    cur.formDiv.push(g.formationDiversity);
    byGen.set(g.generation, cur);
  }
  const gens = [...byGen.entries()].sort((a, b) => a[0] - b[0]);

  const totalRepairs = gaGenerations.reduce((s, g) => s + g.repairedFormations, 0);
  const totalRejected = gaGenerations.reduce((s, g) => s + g.rejectedFormations, 0);
  const totalSims = gaGenerations.reduce((s, g) => s + g.battlesSimulated, 0);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-semibold text-slate-100">Genetic Algorithm Optimization</h2>
        <p className="text-sm text-slate-400 mt-1">
          Generation fitness convergence, composition diversity, and legality repair/rejection telemetry.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Logged Generations</div>
          <div className="text-2xl font-mono tabular-nums text-slate-100 mt-1">
            {gaGenerations.length.toLocaleString()}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Formations Repaired / Rejected</div>
          <div className="text-2xl font-mono tabular-nums text-slate-100 mt-1">
            {totalRepairs.toLocaleString()} / {totalRejected.toLocaleString()}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Total GA Search Battles</div>
          <div className="text-2xl font-mono tabular-nums text-slate-100 mt-1">
            {totalSims.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <LineSeriesChart
          title="Mean Generation Best & Population Fitness"
          xLabel="Generation"
          yLabel="Fitness"
          series={[
            {
              id: 'best',
              label: 'Best Candidate Fitness',
              color: '#3B82F6',
              points: gens.map(([g, v]) => ({ x: g, y: v.best.reduce((s, x) => s + x, 0) / v.best.length })),
            },
            {
              id: 'mean',
              label: 'Population Mean Fitness',
              color: '#94A3B8',
              dash: '5 3',
              points: gens.map(([g, v]) => ({ x: g, y: v.mean.reduce((s, x) => s + x, 0) / v.mean.length })),
            },
          ]}
        />
        <LineSeriesChart
          title="Population Diversity Across Generations"
          xLabel="Generation"
          yLabel="Unique Count"
          formatY={(v) => v.toFixed(1)}
          series={[
            {
              id: 'form',
              label: 'Unique Hex Formations',
              color: '#14B8A6',
              points: gens.map(([g, v]) => ({
                x: g,
                y: v.formDiv.reduce((s, x) => s + x, 0) / v.formDiv.length,
              })),
            },
            {
              id: 'comp',
              label: 'Unique Class Compositions',
              color: '#F59E0B',
              dash: '4 3',
              points: gens.map(([g, v]) => ({
                x: g,
                y: v.compDiv.reduce((s, x) => s + x, 0) / v.compDiv.length,
              })),
            },
          ]}
        />
      </div>
    </div>
  );
};

export const PSOAnalyticsView: React.FC<{ dataset: ActiveDataset }> = ({ dataset }) => {
  const { psoIterations } = dataset;
  const byIter = new Map<number, { best: number[]; mean: number[]; div: number[] }>();
  for (const p of psoIterations) {
    const cur = byIter.get(p.iteration) ?? { best: [], mean: [], div: [] };
    cur.best.push(p.globalBestFitness);
    cur.mean.push(p.meanSwarmFitness);
    cur.div.push(p.swarmDiversity);
    byIter.set(p.iteration, cur);
  }
  const iters = [...byIter.entries()].sort((a, b) => a[0] - b[0]);
  const latest = psoIterations[psoIterations.length - 1];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-semibold text-slate-100">Particle Swarm Optimization</h2>
        <p className="text-sm text-slate-400 mt-1">
          Ring-topology swarm fitness convergence, particle diversity decay, and learned class tactical weights.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <LineSeriesChart
          title="Swarm Global Best vs. Mean Fitness"
          xLabel="Iteration"
          yLabel="Fitness"
          series={[
            {
              id: 'gbest',
              label: 'Global Best Fitness',
              color: '#A855F7',
              points: iters.map(([i, v]) => ({ x: i, y: v.best.reduce((s, x) => s + x, 0) / v.best.length })),
            },
            {
              id: 'mean',
              label: 'Mean Swarm Fitness',
              color: '#94A3B8',
              dash: '5 3',
              points: iters.map(([i, v]) => ({ x: i, y: v.mean.reduce((s, x) => s + x, 0) / v.mean.length })),
            },
          ]}
        />
        <LineSeriesChart
          title="Swarm Spatial Diversity"
          xLabel="Iteration"
          yLabel="Mean L1 Distance"
          formatY={(v) => v.toFixed(3)}
          series={[
            {
              id: 'div',
              label: 'Swarm Diversity',
              color: '#06B6D4',
              points: iters.map(([i, v]) => ({ x: i, y: v.div.reduce((s, x) => s + x, 0) / v.div.length })),
            },
          ]}
        />
      </div>

      {latest && (
        <div className="border border-slate-800 bg-[#111827] p-4 space-y-3">
          <div className="text-sm font-medium text-slate-200">
            Latest Learned Tactical Profile ({CONTROLLER_META[latest.controllerId].label} · R{latest.runIndex} E
            {latest.epoch} Y{latest.year})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs font-mono tabular-nums">
            {UNIT_CLASS_IDS.map((cls) => (
              <div key={cls} className="border border-slate-800 bg-[#0B0F17] p-3 space-y-1.5">
                <div className="text-slate-200 font-semibold capitalize">{cls}</div>
                {Object.entries(latest.bestProfile[cls]).map(([k, val]) => (
                  <div key={k} className="flex justify-between text-slate-400">
                    <span>{k}</span>
                    <span className="text-purple-300">{typeof val === 'number' ? val.toFixed(3) : String(val)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const FormationsView: React.FC<{ dataset: ActiveDataset }> = ({ dataset }) => {
  const { config, battles } = dataset;
  const activeControllers = CONTROLLER_IDS.filter((c) => config.controllers.includes(c));
  const [selectedBattleId, setSelectedBattleId] = useState<string>('');
  const latestSample = useMemo(
    () => battles.find((b) => b.id === selectedBattleId) ?? battles[battles.length - 1],
    [battles, selectedBattleId]
  );

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-semibold text-slate-100">Formations &amp; Class Composition</h2>
        <p className="text-sm text-slate-400 mt-1">
          AI class deployment proportions by controller and spatial hex-grid formation inspector.
        </p>
      </div>

      <div className="border border-slate-800 bg-[#111827] overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-2.5 px-4 font-medium">Controller</th>
              {UNIT_CLASS_IDS.map((cls) => (
                <th key={cls} className="py-2.5 px-4 font-medium text-right capitalize">
                  {cls}
                </th>
              ))}
              <th className="py-2.5 px-4 font-mono text-right">Avg Valor Spent</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {activeControllers.map((cid) => {
              const rows = battles.filter((b) => b.controllerId === cid && b.branchId === 'adaptive');
              const counts: Record<UnitClassId, number> = { knight: 0, barbarian: 0, assassin: 0, archer: 0, mage: 0 };
              let totalUnits = 0;
              let valorSum = 0;
              for (const b of rows) {
                valorSum += b.aiValorSpent;
                for (const u of b.aiFormation) {
                  counts[u.classId]++;
                  totalUnits++;
                }
              }
              return (
                <tr key={cid} className="hover:bg-slate-900/50">
                  <td className="py-2.5 px-4 font-medium" style={{ color: CONTROLLER_META[cid].color }}>
                    {CONTROLLER_META[cid].label}
                  </td>
                  {UNIT_CLASS_IDS.map((cls) => (
                    <td key={cls} className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                      {totalUnits ? `${((counts[cls] / totalUnits) * 100).toFixed(1)}%` : '—'}
                    </td>
                  ))}
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                    {rows.length ? (valorSum / rows.length).toFixed(2) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {latestSample && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <HexFormationSvg
            playerFormation={latestSample.playerFormation}
            aiFormation={latestSample.aiFormation}
            caption={`${CONTROLLER_META[latestSample.controllerId].label} · R${latestSample.runIndex} E${latestSample.epoch} Y${latestSample.year} (${getOpponentStrategyName(latestSample.opponentStrategyId)})`}
          />
          <div className="border border-slate-800 bg-[#111827] p-4 space-y-3">
            <label className="block text-xs text-slate-400 space-y-1">
              <span>Inspect Deployment Sample</span>
              <select
                value={latestSample.id}
                onChange={(e) => setSelectedBattleId(e.target.value)}
                className="w-full bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs font-mono text-slate-200"
              >
                {battles.slice(-60).reverse().map((b) => (
                  <option key={b.id} value={b.id}>
                    {CONTROLLER_META[b.controllerId].shortLabel} · R{b.runIndex} E{b.epoch} Y{b.year} ·{' '}
                    {b.aiWon ? 'AI Win' : 'Player Win'}
                  </option>
                ))}
              </select>
            </label>
            <div className="text-xs font-mono tabular-nums text-slate-300 space-y-1">
              <div>
                Player Synergies:{' '}
                {Object.entries(latestSample.activeSynergies.player)
                  .map(([k, v]) => `${k} R${v}`)
                  .join(', ') || 'None'}
              </div>
              <div>
                AI Synergies:{' '}
                {Object.entries(latestSample.activeSynergies.ai)
                  .map(([k, v]) => `${k} R${v}`)
                  .join(', ') || 'None'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const PerformanceView: React.FC<{ dataset: ActiveDataset }> = ({ dataset }) => {
  const { config, battles } = dataset;
  const activeControllers = CONTROLLER_IDS.filter((c) => config.controllers.includes(c));
  const sizes = [...new Set(battles.map((b) => b.armySizeCondition).filter((v): v is number => v != null))].sort(
    (a, b) => a - b
  );
  const groupKeys = sizes.length ? sizes : [3, 4, 5, 6, 7];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-semibold text-slate-100">Computational Latency &amp; Scalability</h2>
        <p className="text-sm text-slate-400 mt-1">
          GA search, PSO tuning, total preparation, and combat simulation latency across army scales.
        </p>
      </div>

      <BarComparisonChart
        title="Mean Total Preparation + Simulation Time per Battle (ms)"
        maxVal={10}
        formatVal={(v) => `${v.toFixed(2)} ms`}
        items={activeControllers.map((cid) => {
          const rows = battles.filter((b) => b.controllerId === cid && b.branchId === 'adaptive');
          const meanMs = rows.length
            ? rows.reduce((s, b) => s + b.preparationMs + b.combatSimulationMs, 0) / rows.length
            : 0;
          return {
            label: CONTROLLER_META[cid].label,
            value: meanMs,
            color: CONTROLLER_META[cid].color,
            subtitle: `${rows.length} battles`,
          };
        })}
      />

      <div className="border border-slate-800 bg-[#111827] overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-2.5 px-4 font-medium">Controller</th>
              <th className="py-2.5 px-4 font-mono text-right">{sizes.length ? 'Army Size' : 'Year'}</th>
              <th className="py-2.5 px-4 font-mono text-right">n</th>
              <th className="py-2.5 px-4 font-mono text-right">Mean GA (ms)</th>
              <th className="py-2.5 px-4 font-mono text-right">Mean PSO (ms)</th>
              <th className="py-2.5 px-4 font-mono text-right">Mean Combat (ms)</th>
              <th className="py-2.5 px-4 font-mono text-right">Win Rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {activeControllers.flatMap((cid) =>
              groupKeys.map((k) => {
                const rows = battles.filter(
                  (b) =>
                    b.controllerId === cid &&
                    b.branchId === 'adaptive' &&
                    (sizes.length ? b.armySizeCondition === k : b.year === k)
                );
                if (!rows.length) return null;
                const mean = (fn: (b: YearBattleRecord) => number) =>
                  rows.reduce((s, r) => s + fn(r), 0) / rows.length;
                return (
                  <tr key={`${cid}_${k}`} className="hover:bg-slate-900/50">
                    <td className="py-2 px-4 font-medium" style={{ color: CONTROLLER_META[cid].color }}>
                      {CONTROLLER_META[cid].shortLabel}
                    </td>
                    <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-300">
                      {sizes.length ? `${k}v${k}` : `Y${k}`}
                    </td>
                    <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-400">{rows.length}</td>
                    <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-300">
                      {mean((b) => b.gaExecutionMs).toFixed(2)}
                    </td>
                    <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-300">
                      {mean((b) => b.psoExecutionMs).toFixed(2)}
                    </td>
                    <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-300">
                      {mean((b) => b.combatSimulationMs).toFixed(2)}
                    </td>
                    <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-200">
                      {(mean((b) => (b.aiWon ? 1 : 0)) * 100).toFixed(1)}%
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const StatisticsView: React.FC<{ dataset: ActiveDataset }> = ({ dataset }) => {
  const { config, matches, battles } = dataset;
  const activeControllers = CONTROLLER_IDS.filter((c) => config.controllers.includes(c));

  const samples: Partial<Record<ControllerConfigId, number[]>> = {};
  const summaries = activeControllers.map((cid) => {
    const vals = runWinRatesFromRecords(matches, battles, cid);
    samples[cid] = vals;
    return {
      cid,
      stats: summarizeValues(vals, {
        resamples: Math.min(3000, config.bootstrapResamples),
        confidenceLevel: config.confidenceLevel,
      }),
    };
  });

  const pairs = compareControllerMetrics(samples);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-semibold text-slate-100">Statistical Inference</h2>
        <p className="text-sm text-slate-400 mt-1">
          Non-parametric bootstrap CIs ({Math.round(config.confidenceLevel * 100)}%), two-sided Mann–Whitney U tests,
          Holm–Bonferroni adjusted p-values, and Cliff&apos;s delta effect sizes.
        </p>
      </div>

      <div className="border border-slate-800 bg-[#111827] overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-800 text-sm font-medium text-slate-200">
          Per-Controller Run-Level Win Rate Summary
        </div>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-2.5 px-4 font-medium">Controller</th>
              <th className="py-2.5 px-4 font-mono text-right">n Runs</th>
              <th className="py-2.5 px-4 font-mono text-right">Mean ± SD</th>
              <th className="py-2.5 px-4 font-mono text-right">Median (IQR)</th>
              <th className="py-2.5 px-4 font-mono text-right">Bootstrap CI</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {summaries.map(({ cid, stats }) => (
              <tr key={cid} className="hover:bg-slate-900/50">
                <td className="py-2.5 px-4 font-medium" style={{ color: CONTROLLER_META[cid].color }}>
                  {CONTROLLER_META[cid].label}
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-400">{stats.n}</td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-200">
                  {(stats.mean * 100).toFixed(2)}% ± {(stats.sd * 100).toFixed(2)}%
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                  {(stats.median * 100).toFixed(2)}% ({(stats.iqr * 100).toFixed(2)}%)
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-cyan-300">
                  [{(stats.ciLow * 100).toFixed(2)}%, {(stats.ciHigh * 100).toFixed(2)}%]
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="border border-slate-800 bg-[#111827] overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-800 text-sm font-medium text-slate-200">
          Pairwise Comparisons (Mann–Whitney U + Holm–Bonferroni + Cliff&apos;s δ)
        </div>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-2.5 px-4 font-medium">Pair (A vs B)</th>
              <th className="py-2.5 px-4 font-mono text-right">Δ Mean</th>
              <th className="py-2.5 px-4 font-mono text-right">U</th>
              <th className="py-2.5 px-4 font-mono text-right">p (raw)</th>
              <th className="py-2.5 px-4 font-mono text-right">p (Holm)</th>
              <th className="py-2.5 px-4 font-mono text-right">Cliff&apos;s δ</th>
              <th className="py-2.5 px-4 font-mono text-right">Sig.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {pairs.map((p) => (
              <tr key={`${p.a}_${p.b}`} className="hover:bg-slate-900/50">
                <td className="py-2.5 px-4 text-slate-200">
                  {CONTROLLER_META[p.a].shortLabel} vs {CONTROLLER_META[p.b].shortLabel}
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                  {p.meanDiff >= 0 ? '+' : ''}
                  {(p.meanDiff * 100).toFixed(2)}%
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-400">{p.uStatistic.toFixed(1)}</td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-400">
                  {p.pValueRaw.toFixed(4)}
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-200">
                  {p.pValueHolm.toFixed(4)}
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                  {p.cliffsDelta.toFixed(3)} ({p.effectMagnitude})
                </td>
                <td className="py-2.5 px-4 font-mono text-right">
                  <span className={p.significant ? 'text-emerald-400' : 'text-slate-500'}>
                    {p.significant ? 'p < 0.05' : 'n.s.'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const InspectorView: React.FC<{ dataset: ActiveDataset }> = ({ dataset }) => {
  const { battles } = dataset;
  const [selectedId, setSelectedId] = useState<string>('');
  const [snapIndex, setSnapIndex] = useState(0);

  const selected = useMemo(
    () => battles.find((b) => b.id === selectedId) ?? battles[battles.length - 1],
    [battles, selectedId]
  );

  // Re-simulate deterministically on demand with snapshots so ANY battle can be visually replayed!
  const replayResult: BattleResult | null = useMemo(() => {
    if (!selected) return null;
    if (selected.fullTraceResult?.snapshots?.length) return selected.fullTraceResult;
    return runBattleSimulation({
      playerFormation: selected.playerFormation,
      aiFormation: selected.aiFormation,
      playerWeights: selected.playerWeights,
      aiWeights: selected.aiWeights,
      controllers: selected.controllers,
      seed: selected.seed,
      isOverclock: selected.year === 5,
      recordSnapshots: true,
      recordLogs: true,
      recordTelemetry: true,
      playerFaction: 'magic',
    });
  }, [selected]);

  const snapshots = replayResult?.snapshots ?? [];
  const clampedIdx = Math.min(Math.max(0, snapIndex), Math.max(0, snapshots.length - 1));
  const activeSnap = snapshots[clampedIdx] ?? null;

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-semibold text-slate-100">Battle Trace Inspector &amp; Deterministic Replay</h2>
        <p className="text-sm text-slate-400 mt-1">
          Inspect per-battle seeds, formations, tactical weights, combat logs, and step through hex-board snapshots.
        </p>
      </div>

      {!selected ? (
        <div className="border border-slate-800 bg-[#111827] p-8 text-center text-xs text-slate-500">
          No battles recorded yet. Run an experiment to inspect individual battle traces.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="border border-slate-800 bg-[#111827] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  value={selected.id}
                  onChange={(e) => {
                    setSelectedId(e.target.value);
                    setSnapIndex(0);
                  }}
                  className="bg-[#0B0F17] border border-slate-700 px-3 py-1.5 text-xs font-mono text-slate-200 max-w-full"
                >
                  {battles.slice(-100).reverse().map((b) => (
                    <option key={b.id} value={b.id}>
                      {CONTROLLER_META[b.controllerId].shortLabel} · R{b.runIndex} E{b.epoch} Y{b.year} ·{' '}
                      {b.winner.toUpperCase()} ({(b.durationMs / 1000).toFixed(1)}s)
                    </option>
                  ))}
                </select>
                <div className="text-xs font-mono tabular-nums text-slate-400">
                  Seed: {selected.seed} · Tick: {activeSnap?.tick ?? 0}/{selected.ticks}
                </div>
              </div>

              <div className="h-[360px] bg-[#0B0F17] border border-slate-800">
                <HexBoardCanvas
                  phase="BATTLE"
                  playerFormation={selected.playerFormation}
                  aiFormation={selected.aiFormation}
                  lastKnownAiFormation={selected.aiFormation}
                  showLastAiOverlay={false}
                  battleSnapshot={activeSnap}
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

              {snapshots.length > 0 && (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSnapIndex(Math.max(0, clampedIdx - 1))}
                    className="px-2.5 py-1 text-xs border border-slate-700 text-slate-300 hover:bg-slate-800"
                  >
                    Prev
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={snapshots.length - 1}
                    value={clampedIdx}
                    onChange={(e) => setSnapIndex(Number(e.target.value))}
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => setSnapIndex(Math.min(snapshots.length - 1, clampedIdx + 1))}
                    className="px-2.5 py-1 text-xs border border-slate-700 text-slate-300 hover:bg-slate-800"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="border border-slate-800 bg-[#111827] p-4 space-y-2 text-xs font-mono tabular-nums">
              <div className="text-sm font-sans font-medium text-slate-200 mb-2">Battle Outcome</div>
              <div className="flex justify-between">
                <span className="text-slate-400">Winner</span>
                <span className={selected.aiWon ? 'text-teal-400' : 'text-amber-400'}>
                  {selected.winner.toUpperCase()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Duration</span>
                <span className="text-slate-200">{(selected.durationMs / 1000).toFixed(2)}s</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Player HP Rem</span>
                <span className="text-slate-200">{(selected.playerRemainingHpPct * 100).toFixed(1)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">AI HP Rem</span>
                <span className="text-slate-200">{(selected.aiRemainingHpPct * 100).toFixed(1)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">GA / PSO Sims</span>
                <span className="text-slate-200">
                  {selected.gaBattlesConsumed} / {selected.psoBattlesConsumed}
                </span>
              </div>
            </div>

            <div className="border border-slate-800 bg-[#111827] p-4">
              <div className="text-sm font-medium text-slate-200 mb-2">Combat Log</div>
              <div className="h-[260px] overflow-y-auto space-y-1 font-mono text-[11px] text-slate-300">
                {(replayResult?.logs ?? []).slice(0, 80).map((log, i) => (
                  <div key={i} className="border-b border-slate-800/50 pb-1">
                    <span className="text-slate-500">[{log.timeSec.toFixed(2)}s]</span> {log.message}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
