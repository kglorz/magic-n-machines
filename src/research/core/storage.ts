import type {
  AdaptationEpochSnapshot,
  CustomOpponentStrategy,
  ExperimentCheckpoint,
  ExperimentRecord,
  GAGenerationRecord,
  MatchRecord,
  PSOIterationRecord,
  YearBattleRecord,
} from './types';

export interface ExperimentBundle {
  experiment: ExperimentRecord;
  matches: MatchRecord[];
  battles: YearBattleRecord[];
  gaGenerations: GAGenerationRecord[];
  psoIterations: PSOIterationRecord[];
  adaptationSnapshots: AdaptationEpochSnapshot[];
  checkpoint?: ExperimentCheckpoint;
}

const DB_NAME = 'mnm-research-workbench';
const DB_VERSION = 1;
const STORE_BUNDLES = 'bundles';
const STORE_CUSTOM_STRATEGIES = 'custom_strategies';
const LS_INDEX_KEY = 'mnm_research_bundle_ids_v1';
const LS_STRATEGIES_KEY = 'mnm_research_custom_strategies_v1';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_BUNDLES)) {
          db.createObjectStore(STORE_BUNDLES, { keyPath: 'experiment.id' });
        }
        if (!db.objectStoreNames.contains(STORE_CUSTOM_STRATEGIES)) {
          db.createObjectStore(STORE_CUSTOM_STRATEGIES, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function lsBundleKey(id: string): string {
  return `mnm_research_bundle_${id}`;
}

export async function saveExperimentBundle(bundle: ExperimentBundle): Promise<void> {
  const sanitized: ExperimentBundle = {
    ...bundle,
    battles: bundle.battles.map((b) =>
      bundle.experiment.config.loggingLevel === 'FULL_TRACE' ? b : { ...b, fullTraceResult: undefined }
    ),
  };

  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BUNDLES, 'readwrite');
      tx.objectStore(STORE_BUNDLES).put(sanitized);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    }).catch(() => {});
    return;
  }

  try {
    const compact: ExperimentBundle = {
      ...sanitized,
      battles: sanitized.battles.slice(-400).map((b) => ({ ...b, fullTraceResult: undefined })),
    };
    localStorage.setItem(lsBundleKey(bundle.experiment.id), JSON.stringify(compact));
    const ids = JSON.parse(localStorage.getItem(LS_INDEX_KEY) ?? '[]') as string[];
    if (!ids.includes(bundle.experiment.id)) {
      ids.unshift(bundle.experiment.id);
      localStorage.setItem(LS_INDEX_KEY, JSON.stringify(ids.slice(0, 20)));
    }
  } catch {
    // Ignore storage quota errors in constrained sandboxes.
  }
}

export async function loadExperimentBundle(experimentId: string): Promise<ExperimentBundle | null> {
  const db = await openDb();
  if (db) {
    const found = await new Promise<ExperimentBundle | null>((resolve) => {
      const tx = db.transaction(STORE_BUNDLES, 'readonly');
      const req = tx.objectStore(STORE_BUNDLES).get(experimentId);
      req.onsuccess = () => resolve((req.result as ExperimentBundle | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
    if (found) return found;
  }
  try {
    const raw = localStorage.getItem(lsBundleKey(experimentId));
    return raw ? (JSON.parse(raw) as ExperimentBundle) : null;
  } catch {
    return null;
  }
}

export async function listExperimentBundles(): Promise<ExperimentBundle[]> {
  const db = await openDb();
  if (db) {
    const rows = await new Promise<ExperimentBundle[]>((resolve) => {
      const tx = db.transaction(STORE_BUNDLES, 'readonly');
      const req = tx.objectStore(STORE_BUNDLES).getAll();
      req.onsuccess = () => resolve((req.result as ExperimentBundle[] | undefined) ?? []);
      req.onerror = () => resolve([]);
    });
    return rows.sort((a, b) => b.experiment.createdAt - a.experiment.createdAt);
  }
  try {
    const ids = JSON.parse(localStorage.getItem(LS_INDEX_KEY) ?? '[]') as string[];
    const rows = ids
      .map((id) => localStorage.getItem(lsBundleKey(id)))
      .filter((s): s is string => Boolean(s))
      .map((s) => JSON.parse(s) as ExperimentBundle);
    return rows.sort((a, b) => b.experiment.createdAt - a.experiment.createdAt);
  } catch {
    return [];
  }
}

export async function deleteExperimentBundle(experimentId: string): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_BUNDLES, 'readwrite');
      tx.objectStore(STORE_BUNDLES).delete(experimentId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }
  try {
    localStorage.removeItem(lsBundleKey(experimentId));
    const ids = JSON.parse(localStorage.getItem(LS_INDEX_KEY) ?? '[]') as string[];
    localStorage.setItem(LS_INDEX_KEY, JSON.stringify(ids.filter((id) => id !== experimentId)));
  } catch {
    // Ignore
  }
}

export async function saveCustomStrategy(strategy: CustomOpponentStrategy): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_CUSTOM_STRATEGIES, 'readwrite');
      tx.objectStore(STORE_CUSTOM_STRATEGIES).put(strategy);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    return;
  }
  try {
    const all = await listCustomStrategies();
    const filtered = [strategy, ...all.filter((s) => s.id !== strategy.id)];
    localStorage.setItem(LS_STRATEGIES_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore
  }
}

export async function listCustomStrategies(): Promise<CustomOpponentStrategy[]> {
  const db = await openDb();
  if (db) {
    return new Promise<CustomOpponentStrategy[]>((resolve) => {
      const tx = db.transaction(STORE_CUSTOM_STRATEGIES, 'readonly');
      const req = tx.objectStore(STORE_CUSTOM_STRATEGIES).getAll();
      req.onsuccess = () =>
        resolve(((req.result as CustomOpponentStrategy[] | undefined) ?? []).sort((a, b) => b.createdAt - a.createdAt));
      req.onerror = () => resolve([]);
    });
  }
  try {
    const raw = localStorage.getItem(LS_STRATEGIES_KEY);
    return raw ? (JSON.parse(raw) as CustomOpponentStrategy[]) : [];
  } catch {
    return [];
  }
}

function csvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function toCsv(headers: readonly string[], rows: readonly unknown[][]): string {
  return [headers.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n');
}

export function buildMatchesCsv(matches: readonly MatchRecord[]): string {
  return toCsv(
    [
      'id', 'runIndex', 'epoch', 'controllerId', 'branchId', 'opponentStrategyId',
      'winner', 'aiWonMatch', 'scoreCode', 'aiWins', 'playerWins', 'yearsPlayed',
      'totalGaBattles', 'totalPsoBattles', 'totalValidationBattles',
      'totalPreparationMs', 'totalCombatMs', 'totalGaMs', 'totalPsoMs',
    ],
    matches.map((m) => [
      m.id, m.runIndex, m.epoch, m.controllerId, m.branchId, m.opponentStrategyId,
      m.winner, m.aiWonMatch, m.scoreCode, m.aiWins, m.playerWins, m.yearsPlayed,
      m.totalGaBattles, m.totalPsoBattles, m.totalValidationBattles,
      m.totalPreparationMs.toFixed(2), m.totalCombatMs.toFixed(2), m.totalGaMs.toFixed(2), m.totalPsoMs.toFixed(2),
    ])
  );
}

export function buildBattlesCsv(battles: readonly YearBattleRecord[]): string {
  return toCsv(
    [
      'id', 'runIndex', 'epoch', 'year', 'evalIndex', 'controllerId', 'branchId',
      'opponentStrategyId', 'battleKind', 'armySizeCondition', 'seed', 'winner', 'aiWon',
      'ticks', 'durationMs', 'enteredSuddenDeath', 'playerRemainingHpPct', 'aiRemainingHpPct',
      'playerSurvivors', 'aiSurvivors', 'playerTotalDamage', 'aiTotalDamage',
      'aiValorBudget', 'aiValorSpent', 'gaBattlesConsumed', 'psoBattlesConsumed',
      'validationBattlesConsumed', 'gaExecutionMs', 'psoExecutionMs', 'validationMs',
      'preparationMs', 'combatSimulationMs', 'gaGenerationsCount', 'psoIterationsCount',
      'gaAcceptedChange', 'psoAcceptedUpdate',
    ],
    battles.map((b) => [
      b.id, b.runIndex, b.epoch, b.year, b.evalIndex, b.controllerId, b.branchId,
      b.opponentStrategyId, b.battleKind, b.armySizeCondition ?? '', b.seed, b.winner, b.aiWon,
      b.ticks, b.durationMs, b.enteredSuddenDeath, b.playerRemainingHpPct.toFixed(4), b.aiRemainingHpPct.toFixed(4),
      b.playerSurvivors, b.aiSurvivors, b.playerTotalDamage.toFixed(2), b.aiTotalDamage.toFixed(2),
      b.aiValorBudget, b.aiValorSpent, b.gaBattlesConsumed, b.psoBattlesConsumed,
      b.validationBattlesConsumed, b.gaExecutionMs.toFixed(2), b.psoExecutionMs.toFixed(2), b.validationMs.toFixed(2),
      b.preparationMs.toFixed(2), b.combatSimulationMs.toFixed(2), b.gaGenerationsCount, b.psoIterationsCount,
      b.gaAcceptedChange, b.psoAcceptedUpdate,
    ])
  );
}

export function buildGAGenerationsCsv(records: readonly GAGenerationRecord[]): string {
  return toCsv(
    [
      'id', 'runIndex', 'epoch', 'year', 'controllerId', 'branchId', 'generation',
      'populationSize', 'bestFitness', 'meanFitness', 'worstFitness', 'fitnessStdDev',
      'mutationRate', 'crossoverRate', 'compositionDiversity', 'formationDiversity',
      'candidateEvaluations', 'repairedFormations', 'rejectedFormations',
      'validationStatus', 'acceptedFormationChange', 'executionMs', 'battlesSimulated',
    ],
    records.map((g) => [
      g.id, g.runIndex, g.epoch, g.year, g.controllerId, g.branchId, g.generation,
      g.populationSize, g.bestFitness.toFixed(6), g.meanFitness.toFixed(6), g.worstFitness.toFixed(6), g.fitnessStdDev.toFixed(6),
      g.mutationRate, g.crossoverRate, g.compositionDiversity, g.formationDiversity,
      g.candidateEvaluations, g.repairedFormations, g.rejectedFormations,
      g.validationStatus, g.acceptedFormationChange, g.executionMs.toFixed(2), g.battlesSimulated,
    ])
  );
}

export function buildPSOIterationsCsv(records: readonly PSOIterationRecord[]): string {
  return toCsv(
    [
      'id', 'runIndex', 'epoch', 'year', 'controllerId', 'branchId', 'iteration',
      'swarmSize', 'inertiaWeight', 'cognitiveCoeff', 'socialCoeff',
      'globalBestFitness', 'meanSwarmFitness', 'swarmDiversity',
      'validationStatus', 'acceptedUpdate', 'executionMs', 'battlesSimulated',
    ],
    records.map((p) => [
      p.id, p.runIndex, p.epoch, p.year, p.controllerId, p.branchId, p.iteration,
      p.swarmSize, p.inertiaWeight.toFixed(4), p.cognitiveCoeff, p.socialCoeff,
      p.globalBestFitness.toFixed(6), p.meanSwarmFitness.toFixed(6), p.swarmDiversity.toFixed(6),
      p.validationStatus, p.acceptedUpdate, p.executionMs.toFixed(2), p.battlesSimulated,
    ])
  );
}

export function buildAdaptationCsv(records: readonly AdaptationEpochSnapshot[]): string {
  return toCsv(
    [
      'id', 'runIndex', 'epoch', 'controllerId', 'opponentStrategyId', 'switchBlockIndex',
      'isSwitchPoint', 'isImmediatePostSwitch', 'adaptiveWinRate', 'frozenWinRate',
      'previousHistoryWinRate', 'adaptiveBattles', 'frozenBattles', 'previousHistoryBattles',
    ],
    records.map((a) => [
      a.id, a.runIndex, a.epoch, a.controllerId, a.opponentStrategyId, a.switchBlockIndex,
      a.isSwitchPoint, a.isImmediatePostSwitch, a.adaptiveWinRate.toFixed(4), a.frozenWinRate.toFixed(4),
      a.previousHistoryWinRate.toFixed(4), a.adaptiveBattles, a.frozenBattles, a.previousHistoryBattles,
    ])
  );
}

export async function exportBundleZip(bundle: ExperimentBundle): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const serializable: ExperimentBundle = {
    ...bundle,
    battles: bundle.battles.map((b) => ({ ...b, fullTraceResult: undefined })),
  };
  zip.file('experiment.json', JSON.stringify(serializable, null, 2));
  zip.file('matches.csv', buildMatchesCsv(bundle.matches));
  zip.file('battles.csv', buildBattlesCsv(bundle.battles));
  zip.file('ga_generations.csv', buildGAGenerationsCsv(bundle.gaGenerations));
  zip.file('pso_iterations.csv', buildPSOIterationsCsv(bundle.psoIterations));
  zip.file('adaptation_snapshots.csv', buildAdaptationCsv(bundle.adaptationSnapshots));
  return zip.generateAsync({ type: 'blob' });
}

export function triggerFileDownload(filename: string, content: Blob | string, mime = 'text/plain;charset=utf-8'): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
