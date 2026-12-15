import React, { useEffect, useRef, useState } from 'react';
import type { BattleResult } from '../../game/engine/types';
import { createExperimentPreset } from '../core/presets';
import {
  deleteExperimentBundle,
  listCustomStrategies,
  listExperimentBundles,
  saveExperimentBundle,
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
import { ExperimentRunnerController } from '../runner/experimentRunner';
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
import {
  DesignerView,
  ExportView,
  HistoryView,
  OverviewView,
  RunnerView,
  ValidationView,
  type ActiveDataset,
} from './DesignerAndRunnerViews';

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

function emptyStats(config: ExperimentConfig): LiveRunnerStats {
  return {
    status: 'idle',
    activeExperimentId: config.id,
    activeExperimentName: config.name,
    currentRun: 0,
    totalRuns: config.independentRuns,
    currentEpoch: 0,
    totalEpochs: config.epochsPerRun,
    currentYear: 1,
    currentController: null,
    completedRuns: 0,
    completedEpochs: 0,
    completedMatches: 0,
    completedYearBattles: 0,
    gaTrainingSimulations: 0,
    psoTrainingSimulations: 0,
    validationSimulations: 0,
    observationSimulations: 0,
    evaluationSimulations: 0,
    failedSimulations: 0,
    totalSimulatedBattles: 0,
    elapsedMs: 0,
    estimatedRemainingMs: null,
    simulationsPerSecond: 0,
  };
}

export const ResearchWorkbench: React.FC<{ onExit: () => void }> = ({ onExit }) => {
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

  const runnerRef = useRef<ExperimentRunnerController | null>(null);

  const refreshArchive = async () => {
    const [bundles, custom] = await Promise.all([listExperimentBundles(), listCustomStrategies()]);
    setSavedBundles(bundles);
    setCustomStrategies(custom);
  };

  useEffect(() => {
    void refreshArchive();
    return () => {
      runnerRef.current?.stop();
    };
  }, []);

  const handleSelectPreset = (type: ExperimentType) => {
    const next = createExperimentPreset(type);
    setConfig(next);
    setStats(emptyStats(next));
    setMatches([]);
    setBattles([]);
    setGaGenerations([]);
    setPsoIterations([]);
    setAdaptationSnapshots([]);
    setVisualBattle(null);
  };

  const launchExperiment = async (resumeFrom?: {
    bundle: ExperimentBundle;
    checkpoint: ExperimentCheckpoint;
  }) => {
    const targetConfig = resumeFrom ? resumeFrom.bundle.experiment.config : { ...config, id: `exp_${config.experimentType}_${Date.now().toString(36)}` };
    if (!resumeFrom) {
      setConfig(targetConfig);
      setMatches([]);
      setBattles([]);
      setGaGenerations([]);
      setPsoIterations([]);
      setAdaptationSnapshots([]);
    } else {
      setConfig(targetConfig);
      setMatches(resumeFrom.bundle.matches);
      setBattles(resumeFrom.bundle.battles);
      setGaGenerations(resumeFrom.bundle.gaGenerations);
      setPsoIterations(resumeFrom.bundle.psoIterations);
      setAdaptationSnapshots(resumeFrom.bundle.adaptationSnapshots);
    }

    const runner = new ExperimentRunnerController();
    runnerRef.current = runner;

    const matchAcc: MatchRecord[] = resumeFrom ? [...resumeFrom.bundle.matches] : [];
    const battleAcc: YearBattleRecord[] = resumeFrom ? [...resumeFrom.bundle.battles] : [];
    const gaAcc: GAGenerationRecord[] = resumeFrom ? [...resumeFrom.bundle.gaGenerations] : [];
    const psoAcc: PSOIterationRecord[] = resumeFrom ? [...resumeFrom.bundle.psoIterations] : [];
    const adaptAcc: AdaptationEpochSnapshot[] = resumeFrom ? [...resumeFrom.bundle.adaptationSnapshots] : [];

    const output = await runner.run(
      targetConfig,
      customStrategies,
      {
        onStats: (s) => setStats(s),
        onMatch: (m) => {
          matchAcc.push(m);
          setMatches([...matchAcc]);
        },
        onBattle: (b) => {
          battleAcc.push(b);
          setBattles([...battleAcc]);
        },
        onGAGeneration: (g) => {
          gaAcc.push(g);
          setGaGenerations([...gaAcc]);
        },
        onPSOIteration: (p) => {
          psoAcc.push(p);
          setPsoIterations([...psoAcc]);
        },
        onAdaptationSnapshot: (a) => {
          adaptAcc.push(a);
          setAdaptationSnapshots([...adaptAcc]);
        },
        onVisualBattle: (result, label) => {
          setVisualBattle({ result, label });
        },
        onCheckpoint: (checkpoint) => {
          void saveExperimentBundle({
            experiment: {
              id: targetConfig.id,
              config: targetConfig,
              status: 'paused',
              createdAt: targetConfig.createdAt,
              engineVersion: 1,
              battlefieldVersion: 1,
              tacticalPolicyVersion: 1,
              systemInfo: {
                userAgent: navigator.userAgent,
                hardwareConcurrency: navigator.hardwareConcurrency || 4,
                executionMode: targetConfig.executionMode,
                backend: 'typescript-parity',
              },
              stats: checkpoint.liveStats,
            },
            matches: matchAcc,
            battles: battleAcc,
            gaGenerations: gaAcc,
            psoIterations: psoAcc,
            adaptationSnapshots: adaptAcc,
            checkpoint,
          });
        },
      },
      resumeFrom?.checkpoint
    );

    await saveExperimentBundle({
      experiment: output.record,
      matches: [...matchAcc],
      battles: [...battleAcc],
      gaGenerations: [...gaAcc],
      psoIterations: [...psoAcc],
      adaptationSnapshots: [...adaptAcc],
      checkpoint: output.checkpoint,
    });
    await refreshArchive();
  };

  const handlePauseToggle = () => {
    const runner = runnerRef.current;
    if (!runner) return;
    if (runner.isPaused()) {
      runner.resume();
      setStats((s) => ({ ...s, status: 'running' }));
    } else {
      runner.pause();
      setStats((s) => ({ ...s, status: 'paused' }));
    }
  };

  const handleStop = () => {
    runnerRef.current?.stop();
  };

  const handleRunValidation = async () => {
    setValidationRunning(true);
    await runValidationChecks((res) => setValidationResults(res));
    setValidationRunning(false);
  };

  const dataset: ActiveDataset = {
    config,
    stats,
    matches,
    battles,
    gaGenerations,
    psoIterations,
    adaptationSnapshots,
  };

  const activeNavTitle =
    NAV_GROUPS.flatMap((g) => g.items).find((item) => item.id === page)?.label ?? 'Overview';

  return (
    <div className="h-dvh flex flex-col bg-[#0B0F17] text-slate-200 overflow-hidden font-sans">
      <header className="h-14 shrink-0 border-b border-slate-800 bg-[#111827] px-6 flex items-center justify-between gap-8">
        <span className="text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          Magic &amp; Machines Research Lab
        </span>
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

            {page === 'overview' && (
              <OverviewView
                dataset={dataset}
                onNavigate={setPage}
                onSelectPreset={handleSelectPreset}
                onStartRun={() => void launchExperiment()}
              />
            )}
            {page === 'designer' && (
              <DesignerView
                config={config}
                customStrategies={customStrategies}
                onChange={setConfig}
                onSelectPreset={handleSelectPreset}
                onStartRun={() => {
                  setPage('runner');
                  void launchExperiment();
                }}
              />
            )}
            {page === 'runner' && (
              <RunnerView
                dataset={dataset}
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
            {page === 'history' && (
              <HistoryView
                bundles={savedBundles}
                activeId={config.id}
                onLoad={(b) => {
                  setConfig(b.experiment.config);
                  setStats(b.experiment.stats);
                  setMatches(b.matches);
                  setBattles(b.battles);
                  setGaGenerations(b.gaGenerations);
                  setPsoIterations(b.psoIterations);
                  setAdaptationSnapshots(b.adaptationSnapshots);
                  setPage('overview');
                }}
                onResume={(b) => {
                  if (!b.checkpoint) return;
                  setPage('runner');
                  void launchExperiment({ bundle: b, checkpoint: b.checkpoint });
                }}
                onDelete={(id) => {
                  void deleteExperimentBundle(id).then(() => refreshArchive());
                }}
              />
            )}
            {page === 'export' && <ExportView dataset={dataset} />}
          </div>
        </main>
      </div>
    </div>
  );
};
