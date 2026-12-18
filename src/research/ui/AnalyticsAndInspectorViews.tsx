import React, { useMemo, useState } from 'react';
import { UNIT_CLASS_IDS } from '../../game/engine/classes';
import { runBattleSimulation } from '../../game/engine/simulator';
import type { BattleResult, UnitClassId } from '../../game/engine/types';
import { getDefaultSettings } from '../../game/engine/persistence';
import { HexBoardCanvas } from '../../game/components/HexBoardCanvas';
import { rates, adaptation, deployments, inference } from '../core/stats';
import { condition } from './conditions';
import { getOpponentStrategyName } from '../opponents/strategies';
import type { ActiveDataset } from './DesignerAndRunnerViews';
import { HexFormationSvg } from './ResearchCharts';
type View = React.FC<{ dataset: ActiveDataset }>;
const preview = (title: string, rows: object[]) => {
  const keys = Object.keys(rows[0] ?? {});
  return (
    <section className="my-5 overflow-x-auto">
      <h2>{title}</h2>
      <p>{rows.length} rows · first 100 shown · — means undefined</p>
      <table className="text-xs font-mono">
        <thead>
          <tr>
            {keys.map((k) => (
              <th className="p-2" key={k}>
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 100).map((row, i) => (
            <tr key={i} className="border-b border-slate-800">
              {Object.values(row).map((v, j) => (
                <td key={j} className="p-2">
                  {v == null
                    ? '—'
                    : typeof v === 'number'
                      ? +v.toFixed(5)
                      : typeof v === 'object'
                        ? JSON.stringify(v)
                        : String(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};
export const MatchAnalyticsView: View = ({ dataset: d }) => (
  <>
    {preview(
      'Primary held-out rates by reached Year',
      d.config.controllers.flatMap((controller) => {
        const r = rates(d.matches.filter((m) => m.controllerId === controller));
        return [r.mwr, ...r.ywr].map((v, i) => ({
          ...condition(controller),
          measure: i ? 'YWR ' + i : 'MWR',
          ...v,
        }));
      }),
    )}
    {preview(
      'Supplementary test · Fixed army with default weights',
      d.matches
        .filter((m) => m.role === 'diagnostic')
        .map((m) => ({
          case: m.caseKey,
          weightSource: 'Default',
          defaultWin: m.aiWonMatch,
          basicWin: d.matches.find(
            (x) =>
              x.caseKey === m.caseKey &&
              x.controllerId === 'rule_based' &&
              x.role === 'test' &&
              x.branchId === 'adaptive',
          )?.aiWonMatch,
          tunedWin: d.matches.find(
            (x) => x.caseKey === m.caseKey && x.controllerId === 'pso_only' && x.branchId === 'adaptive',
          )?.aiWonMatch,
        })),
    )}
    {preview(
      'Isolated tests only',
      d.battles
        .filter((b) => !b.matchId && b.role === 'test')
        .map((b) => ({
          ...condition(b.controllerId, b.role),
          year: b.year,
          size: b.armySizeCondition,
          winner: b.winner,
        })),
    )}
  </>
);
export const AdaptationView: View = ({ dataset: d }) => {
  const a = adaptation(d.matches, d.config);
  return (
    <>
      {preview('Legacy v3 recovery among eligible switches', [a.recovered])}
      {preview(
        'Matched differences in percentage points',
        a.differences.map((d) => ({ ...condition(d.controller), ...d })),
      )}
      {preview(
        'Recovery requires five prior checkpoints and a complete block',
        a.switches.map((s) => ({ ...condition(s.controller), ...s })),
      )}
      {preview(
        'Same-Year pre-checkpoint and deployed policies',
        d.battles
          .filter((b) => b.role === 'observation')
          .map((b) => ({
            year: b.year,
            ...condition(b.controllerId, b.role),
            before: b.before,
            formation: b.aiFormation,
            weights: b.aiWeights,
          })),
      )}
    </>
  );
};
export const GAAnalyticsView: View = ({ dataset: d }) =>
  preview(
    'GA finalist panel within each search',
    d.gaGenerations.map((g) => ({
      ...condition(g.controllerId),
      search: g.searchId,
      generation: g.generation,
      simulations: g.cumulative,
      bestSoFar: g.bestSoFar,
      validation: g.validationStatus,
      repaired: g.repairedFormations,
      rejected: g.rejectedFormations,
    })),
  );
export const PSOAnalyticsView: View = ({ dataset: d }) =>
  preview(
    'PSO fixed training panel within each search',
    d.psoIterations.map((p) => ({
      ...condition(p.controllerId),
      search: p.searchId,
      iteration: p.iteration,
      phase: p.phase,
      simulations: p.cumulative,
      bestSoFar: p.globalBestFitness,
      persistent: p.validationStatus,
    })),
  );
function labelledBlocks(rows: ReturnType<typeof deployments>) {
  return rows.map(({ key, ...row }) => {
    const [run, controller, block, size] = key.split('/');
    return { run, ...condition(controller as Parameters<typeof condition>[0]), block, size, ...row };
  });
}
export const FormationsView: View = ({ dataset: d }) =>
  preview(
    'Deployment diversity by run / arm / block / size',
    labelledBlocks(d.blocks ?? deployments(d.battles)),
  );
export const PerformanceView: View = ({ dataset: d }) =>
  preview(
    'Scalability by run / arm / block / size',
    d.config.experimentType === 'D_scalability'
      ? labelledBlocks(d.blocks ?? deployments(d.battles.filter((b) => b.battleKind === 'scalability')))
      : [],
  );
export const StatisticsView: View = ({ dataset: d }) => (
  <>
    <p>
      Whole-run paired contrasts in percentage points · 10,000 stratified resamples · 95% percentile intervals
    </p>
    <pre>
      {JSON.stringify(inference(d.matches, d.config) ?? 'Incomplete cohort or missing pairs', null, 2)}
    </pre>
    <p>
      Open Run History and choose Analyze saved matches. Null intervals indicate insufficient replication
      within sequences.
    </p>
  </>
);
export const InspectorView: React.FC<{ dataset: ActiveDataset }> = ({ dataset }) => {
  const { battles } = dataset;
  const [selectedId, setSelectedId] = useState<string>('');
  const [snapIndex, setSnapIndex] = useState(0);

  const selected = useMemo(
    () => battles.find((b) => b.id === selectedId) ?? battles[battles.length - 1],
    [battles, selectedId],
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
      tacticalStage:
        selected.tacticalRevision === 3
          ? 'mana'
          : selected.tacticalRevision === 2
            ? 'coordinated'
            : 'original',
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
        <h2 className="text-xl font-semibold text-slate-100">
          Battle Trace Inspector &amp; Deterministic Replay
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Last 100 battles and first 80 logs per preview. Inspect per-battle seeds, formations, tactical
          weights, combat logs, and step through hex-board snapshots.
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
                  {battles
                    .slice(-100)
                    .reverse()
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {condition(b.controllerId, b.role).name} ·{' '}
                        {condition(b.controllerId, b.role).weightSource} · R{b.runIndex} E{b.epoch} Y{b.year}{' '}
                        · {b.winner.toUpperCase()} ({(b.durationMs / 1000).toFixed(1)}s)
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
