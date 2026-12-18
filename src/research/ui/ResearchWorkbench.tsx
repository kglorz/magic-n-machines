import { V4View } from './V4View';
import { terms } from './conditions';
import { blockCollector } from '../core/stats';
import React, { useEffect, useRef, useState } from 'react';
import type { BattleResult } from '../../game/engine/types';
import { createExperimentPreset } from '../core/presets';
import {
  journal,
  triggerFileDownload,
  type Head,
  listCustomStrategies,
  listExperimentBundles,
  type ExperimentBundle,
} from '../core/storage';
import type {
  AdaptationEpochSnapshot,
  CustomOpponentStrategy,
  ExperimentCheckpoint,
  ExperimentConfig,
  ExperimentType,
  GAGenerationRecord,
  LiveRunnerStats,
  MatchRecord,
  PSOIterationRecord,
  ResearchPageId,
  ValidationCheckResult,
  YearBattleRecord,
} from '../core/types';
import { runValidationChecks } from '../core/validationSuite';
import { emptyStats } from '../runner/experimentRunner';
import type { RunnerProgress } from '../runner/progress';
import type { Start, Update, Preview } from './research.worker';
import {
  AdaptationView,
  FormationsView,
  GAAnalyticsView,
  InspectorView,
  MatchAnalyticsView,
  PerformanceView,
  PSOAnalyticsView,
  StatisticsView,
} from './AnalyticsAndInspectorViews';
import { DesignerView, RunnerView, ValidationView, type ActiveDataset } from './DesignerAndRunnerViews';

const NAV_GROUPS: Array<{
  heading: string;
  items: Array<{ id: ResearchPageId; label: string }>;
}> = [
  {
    heading: 'Experiment',
    items: [
      { id: 'overview', label: 'Overview' },
      { id: 'designer', label: 'Experiment Designer' },
      { id: 'runner', label: 'Runner Console' },
    ],
  },
  {
    heading: 'Telemetry & Analysis',
    items: [
      { id: 'match_analytics', label: 'Match Analytics' },
      { id: 'adaptation', label: 'Adaptation Curves' },
      { id: 'ga', label: 'GA Evolution' },
      { id: 'pso', label: 'PSO Swarm' },
      { id: 'formations', label: 'Formations' },
      { id: 'performance', label: 'Scalability & Timing' },
      { id: 'statistics', label: 'Statistical Tests' },
    ],
  },
  {
    heading: 'Audit & Storage',
    items: [
      { id: 'inspector', label: 'Battle Inspector' },
      { id: 'validation', label: 'Verification Suite' },
      { id: 'history', label: 'Run History' },
      { id: 'export', label: 'Export Data' },
    ],
  },
];

export const ResearchWorkbench: React.FC<{ onExit: () => void }> = ({ onExit }) => {
  const [draft4, setDraft4] = useState(false);
  const [page, setPage] = useState<ResearchPageId>('overview');
  const [config, setConfig] = useState<ExperimentConfig>(() => createExperimentPreset('pilot'));
  const [stats, setStats] = useState<LiveRunnerStats>(() => emptyStats(config));
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [battles, setBattles] = useState<YearBattleRecord[]>([]);
  const [gaGenerations, setGaGenerations] = useState<GAGenerationRecord[]>([]);
  const [psoIterations, setPsoIterations] = useState<PSOIterationRecord[]>([]);
  const [adaptationSnapshots, setAdaptationSnapshots] = useState<AdaptationEpochSnapshot[]>([]);
  const [visualBattle, setVisualBattle] = useState<{ result: BattleResult; label: string } | null>(null);
  const [savedBundles, setSavedBundles] = useState<ExperimentBundle[]>([]);
  const [customStrategies, setCustomStrategies] = useState<CustomOpponentStrategy[]>([]);
  const [validationResults, setValidationResults] = useState<ValidationCheckResult[]>([]);
  const [validationRunning, setValidationRunning] = useState(false);

  const runnerRef = useRef<Worker | null>(null);
  const [live, setLive] = useState<RunnerProgress | null>(null);
  const [pending, setPending] = useState<'pause' | 'stop' | null>(null);

  const [heads, setHeads] = useState<Head[]>([]);
  const [failure, setFailure] = useState('');
  const [part, setPart] = useState(1);
  const [active, setActive] = useState<ExperimentConfig | null>(null);
  const [failures, setFailures] = useState<string[]>([]);
  const [cohort, setCohort] = useState<{
    config: ExperimentConfig;
    cursor: number;
    blocks: ActiveDataset['blocks'];
    matches: MatchRecord[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const refreshArchive = async () => {
    const db = await journal();
    try {
      setHeads(await db.list());
    } finally {
      db.close();
    }
  };
  useEffect(() => {
    try {
      const entries = Object.keys(localStorage)
        .filter((k) => k.startsWith('mnm_research_failure_v2_'))
        .map((k) => localStorage.getItem(k)!);
      setFailures(entries);
    } catch (e) {
      setFailure('Cannot read failure records. ' + String(e));
    }
    void refreshArchive().catch((e) => setFailure(String(e)));
    void listCustomStrategies()
      .then(setCustomStrategies)
      .catch((e) => setFailure(String(e)));
    void listExperimentBundles()
      .then(setSavedBundles)
      .catch((e) => setFailure(String(e)));
    return () => runnerRef.current?.postMessage('stop');
  }, []);
  const handleSelectPreset = (type: ExperimentType) => {
    if (!runnerRef.current) setConfig(createExperimentPreset(type));
  };
  function display(p: Preview, running = false) {
    setCohort(null);
    setActive(p.record.config);
    setPart(p.checkpoint.cursor);
    setStats(
      !running && p.record.stats.status === 'running'
        ? { ...p.record.stats, status: 'stopped' }
        : p.record.stats,
    );
    setMatches(p.matches);
    setBattles(p.battles);
    setGaGenerations(p.gaGenerations);
    setPsoIterations(p.psoIterations);
  }
  async function open(h: Head, n: number, download = false) {
    const db = await journal();
    try {
      const p = await db.load(h.id, n);
      if (download)
        triggerFileDownload(
          h.id + '-' + n + '.zip',
          new Blob([new Uint8Array(await db.bytes(h.id, n))], { type: 'application/zip' }),
        );
      else {
        display(p);
        setPage('match_analytics');
      }
    } finally {
      db.close();
    }
  }
  async function analyze(h: Head) {
    setBusy(true);
    try {
      const db = await journal();
      try {
        const rows: MatchRecord[] = [];
        const blocks = blockCollector();
        for (let i = 1; i <= h.cursor; i++) {
          const p = await db.load(h.id, i);
          if (JSON.stringify(h.record.manifest) !== JSON.stringify(p.record.manifest))
            throw Error('Mixed manifests');
          rows.push(...p.matches);
          blocks.add(p.battles);
        }
        if (rows.length !== h.record.stats.completedMatches) throw Error('Missing matches');
        setCohort({ config: h.record.config, cursor: h.cursor, blocks: blocks.finish(), matches: rows });
        setPage('match_analytics');
      } finally {
        db.close();
      }
    } finally {
      setBusy(false);
    }
  }
  const launchExperiment = async (h?: Head) => {
    if (busy || runnerRef.current) return;
    setCohort(null);
    setLive(null);
    setPending(null);
    setBusy(true);
    setFailure('');
    setPage('runner');
    let db: Awaited<ReturnType<typeof journal>> | undefined;
    const attempt = h?.record.config ?? {
      ...config,
      id: 'exp_' + crypto.randomUUID(),
      createdAt: Date.now(),
    };
    let committed = h?.cursor ?? 0;
    let progress: LiveRunnerStats | undefined;
    try {
      db = await journal();
      const prior = h ? await db.load(h.id, h.cursor) : undefined;
      const c = prior?.record.config ?? attempt;
      if (prior) display(prior);
      else {
        setActive(c);
        setMatches([]);
        setBattles([]);
        setGaGenerations([]);
        setPsoIterations([]);
        setStats(emptyStats(c));
      }
      const worker = new Worker(new URL('./research.worker.ts', import.meta.url), { type: 'module' });
      runnerRef.current = worker;
      const start: Start = {
        config: c,
        custom: prior?.checkpoint.manifest.custom ?? customStrategies,
        resume: prior?.checkpoint,
      };
      setStats((s) => ({ ...s, status: 'running' }));
      await new Promise<void>((resolve, reject) => {
        worker.onerror = (e) => reject(Error(e.message || 'Research worker failed to start'));
        worker.onmessageerror = () => reject(Error('Unreadable research worker message'));
        worker.onmessage = ({ data }: MessageEvent<Update>) => {
          switch (data.type) {
            case 'live':
              progress = data.progress.stats;
              setLive(data.progress);
              break;
            case 'paused':
              setStats((s) => ({ ...s, status: 'paused' }));
              setPending((p) => (p === 'pause' ? null : p));
              break;
            case 'saved':
              committed = data.preview.checkpoint.cursor;
              display(data.preview, true);
              setLive(null);
              setHeads(data.heads);
              break;
            case 'done':
              setStats(data.stats);
              resolve();
              break;
            case 'failed':
              reject(Error(data.message));
          }
        };
        worker.postMessage(start);
      });
    } catch (e) {
      const failureId = crypto.randomUUID();
      const note = JSON.stringify({
        failureId,
        config: attempt,
        at: Date.now(),
        lastCommitted: committed,
        progress,
        error: String(e),
      });
      setFailures((log) => [...log, note]);
      try {
        localStorage.setItem('mnm_research_failure_v2_' + failureId, note);
        setFailure(String(e));
      } catch {
        setFailure(String(e) + ' Failure log could not be saved. Download it from Export before leaving.');
      }
      setStats((s) => ({ ...s, status: 'error', lastError: String(e) }));
    } finally {
      db?.close();
      runnerRef.current?.terminate();
      runnerRef.current = null;
      setPending(null);
      setLive(null);
      setBusy(false);
    }
  };
  const handlePauseToggle = () => {
    const runner = runnerRef.current;
    if (!runner) return;
    if (stats.status === 'paused') {
      runner.postMessage('resume');
      setStats((s) => ({ ...s, status: 'running' }));
    } else {
      setPending('pause');
      runner.postMessage('pause');
    }
  };

  const handleStop = () => {
    setPending('stop');
    runnerRef.current?.postMessage('stop');
  };

  const handleRunValidation = async () => {
    setValidationRunning(true);
    await runValidationChecks((res) => setValidationResults(res));
    setValidationRunning(false);
  };

  const whole =
    cohort && ['match_analytics', 'statistics', 'adaptation', 'formations', 'performance'].includes(page)
      ? cohort
      : null;
  const dataset: ActiveDataset = {
    config: whole?.config ?? active ?? config,
    stats,
    matches: whole?.matches ?? matches,
    blocks: whole?.blocks,
    battles: whole ? [] : battles,
    gaGenerations,
    psoIterations,
    adaptationSnapshots,
  };

  if (draft4)
    return (
      <div className="h-dvh overflow-auto bg-[#0B0F17] text-slate-200">
        <V4View back={() => setDraft4(false)} />
      </div>
    );

  const activeNavTitle =
    NAV_GROUPS.flatMap((g) => g.items).find((item) => item.id === page)?.label ?? 'Overview';

  return (
    <div className="h-dvh flex flex-col bg-[#0B0F17] text-slate-200 overflow-hidden font-sans">
      <header className="min-h-14 shrink-0 border-b border-slate-800 bg-[#111827] px-3 md:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          Research Hub · v3
        </span>
        <button className="text-teal-300 text-sm" disabled={busy} onClick={() => setDraft4(true)}>
          Draft 4 study
        </button>
        <div className="hidden md:flex items-center gap-6 text-xs text-slate-400">
          <button
            type="button"
            onClick={() => setPage('overview')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => setPage('designer')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Designer
          </button>
          <button
            type="button"
            onClick={() => setPage('statistics')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Statistics
          </button>
          <button
            type="button"
            onClick={() => setPage('inspector')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Inspector
          </button>
          <button
            type="button"
            onClick={() => setPage('export')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Export
          </button>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="px-3.5 py-1.5 text-xs font-medium border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          Back to Game
        </button>
      </header>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <aside className="w-60 shrink-0 border-r border-slate-800 bg-[#0F141F] overflow-y-auto p-4 space-y-6 hidden md:block">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading} className="space-y-1">
              <div className="px-2 pb-1 text-xs font-medium text-slate-500">{group.heading}</div>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPage(item.id)}
                  className={`w-full text-left px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                    page === item.id
                      ? 'bg-slate-800 text-teal-300 font-medium'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </aside>

        <main className="flex-1 min-h-0 overflow-y-auto p-6">
          <div className="md:hidden mb-4 flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <span className="text-xs text-slate-400">Section</span>
            <select
              value={page}
              onChange={(e) => setPage(e.target.value as ResearchPageId)}
              className="bg-[#111827] border border-slate-700 px-3 py-1.5 text-xs text-slate-200"
            >
              {NAV_GROUPS.flatMap((g) => g.items).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="max-w-6xl mx-auto">
            <div className="text-xs text-slate-500 mb-3">
              Research Lab / <span className="text-slate-300">{activeNavTitle}</span>
            </div>

            {failure && (
              <p role="alert" className="text-rose-300">
                {failure}
              </p>
            )}
            {page === 'overview' && (
              <section className="space-y-4">
                <h2>Research Hub · protocol v3</h2>
                <p>{terms}</p>
                <p>
                  The pilot uses one observation and four held-out matches per checkpoint. Use the optional
                  default-weight test to measure how much PSO adds on the same fixed army.
                </p>
                <button disabled={busy} className="block text-teal-300" onClick={() => setDraft4(true)}>
                  Open the draft 4 study
                </button>
                <p>
                  Valor is provisional. Official collection is blocked. Existing experiments are exploratory.
                </p>
                <button onClick={() => setPage('designer')} className="text-teal-300">
                  Open Experiment Designer
                </button>
              </section>
            )}
            {page === 'designer' && (
              <fieldset disabled={busy}>
                <DesignerView
                  config={config}
                  customStrategies={customStrategies}
                  onChange={(next) => setConfig({ ...next, classification: 'custom' })}
                  onSelectPreset={handleSelectPreset}
                  onStartRun={() => void launchExperiment()}
                />
              </fieldset>
            )}
            {whole && (
              <p>
                Match cohort through checkpoint {whole.cursor} · {whole.config.id} ·{' '}
                {whole.config.classification}. Load a partition to inspect individual policies.
              </p>
            )}
            {!whole && active && !['overview', 'designer', 'history', 'export', 'runner'].includes(page) && (
              <p>
                Preview of saved checkpoint {part} · {active.id} · {active.classification}
              </p>
            )}
            {page === 'runner' && (
              <RunnerView
                dataset={dataset}
                live={live}
                pending={pending}
                visualBattle={visualBattle}
                onStart={() => void launchExperiment()}
                onPauseToggle={handlePauseToggle}
                onStop={handleStop}
              />
            )}
            {page === 'match_analytics' && <MatchAnalyticsView dataset={dataset} />}
            {page === 'adaptation' && <AdaptationView dataset={dataset} />}
            {page === 'ga' && <GAAnalyticsView dataset={dataset} />}
            {page === 'pso' && <PSOAnalyticsView dataset={dataset} />}
            {page === 'formations' && <FormationsView dataset={dataset} />}
            {page === 'performance' && <PerformanceView dataset={dataset} />}
            {page === 'statistics' && <StatisticsView dataset={dataset} />}
            {page === 'inspector' && <InspectorView dataset={dataset} />}
            {page === 'validation' && (
              <ValidationView
                results={validationResults}
                running={validationRunning}
                onRunChecks={() => void handleRunValidation()}
              />
            )}
            {(page === 'history' || page === 'export') && (
              <section className="space-y-4">
                <p>One verified ZIP per committed checkpoint. Uncommitted work is replayed on restore.</p>
                <label>
                  Partition{' '}
                  <input
                    type="number"
                    min={1}
                    value={part}
                    onChange={(e) => setPart(Number(e.target.value))}
                  />
                </label>
                {heads.map((h) => (
                  <div key={h.id} className="space-x-3">
                    <p>
                      {h.id} · {h.record.config.classification} ·{' '}
                      {h.record.status === 'completed' ? 'completed' : 'resumable'} · {h.cursor} partitions ·
                      last ZIP {h.bytes} bytes
                    </p>
                    <button
                      disabled={busy || part > h.cursor}
                      onClick={() => void open(h, part).catch((e) => setFailure(String(e)))}
                    >
                      Load partition
                    </button>
                    <button
                      disabled={part > h.cursor}
                      onClick={() => void open(h, part, true).catch((e) => setFailure(String(e)))}
                    >
                      Download ZIP
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => void analyze(h).catch((e) => setFailure(String(e)))}
                    >
                      Analyze saved matches
                    </button>
                    {h.record.status !== 'completed' && (
                      <button disabled={busy} onClick={() => void launchExperiment(h)}>
                        Restore checkpoint
                      </button>
                    )}
                  </div>
                ))}
                {failures.map((note, i) => (
                  <div key={i}>
                    Failed attempt · excluded from summaries{' '}
                    <button onClick={() => triggerFileDownload('failed-attempt-' + i + '.json', note)}>
                      Download failure JSON
                    </button>
                  </div>
                ))}
                {savedBundles.map((b) => (
                  <div key={b.experiment.id}>
                    Legacy · exploratory · read only · {b.experiment.id}
                    <button onClick={() => triggerFileDownload(b.experiment.id + '.json', JSON.stringify(b))}>
                      Download original JSON
                    </button>
                  </div>
                ))}
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
