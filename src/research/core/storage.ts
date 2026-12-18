import JSZip from 'jszip';
import type { Part } from '../runner/experimentRunner';
import { condition, terms } from '../v4/design';
import { CONTROLLER_META } from './types';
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

async function legacyRows<T>(store: string, local: () => T[]): Promise<T[]> {
  const db = await openDb();
  const rows = local();
  if (!db) return rows;
  try {
    const saved = await new Promise<T[]>((resolve, reject) => {
      const req = db.transaction(store, 'readonly').objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return [...saved, ...rows];
  } finally {
    db.close();
  }
}
export async function listExperimentBundles() {
  return legacyRows<ExperimentBundle>(STORE_BUNDLES, () =>
    (JSON.parse(localStorage.getItem(LS_INDEX_KEY) ?? '[]') as string[])
      .map((id) => localStorage.getItem(lsBundleKey(id)))
      .filter(Boolean)
      .map((x) => JSON.parse(x!)),
  );
}
export async function listCustomStrategies() {
  return legacyRows<CustomOpponentStrategy>(STORE_CUSTOM_STRATEGIES, () =>
    JSON.parse(localStorage.getItem(LS_STRATEGIES_KEY) ?? '[]'),
  );
}
export function triggerFileDownload(
  filename: string,
  content: Blob | string,
  mime = 'text/plain;charset=utf-8',
): void {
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

const tables = ['battles', 'matches', 'searches', 'trials', 'gaGenerations', 'psoIterations'] as const;
function check(value: unknown, message = 'Invalid checkpoint'): asserts value {
  if (!value) throw Error(message);
}
export function validatePart(p: Part) {
  const { checkpoint: cp, record, matches, battles, searches, trials } = p,
    c = record.config;
  check(
    record.id === cp.experimentId &&
      record.id === c.id &&
      JSON.stringify(record.manifest) === JSON.stringify(cp.manifest) &&
      JSON.stringify(c) === JSON.stringify(cp.manifest.config) &&
      cp.liveStats.completedEpochs === cp.cursor &&
      cp.cursor === (cp.runIndex - 1) * c.epochsPerRun + cp.epochIndex,
  );
  const ids = new Set<string>();
  for (const table of tables)
    for (const row of p[table]) {
      check(!ids.has(row.id) && row.id.startsWith(record.id + '/'), 'Duplicate or invalid key ' + row.id);
      ids.add(row.id);
    }
  const m = new Map(matches.map((x) => [x.id, x])),
    b = new Map(battles.map((x) => [x.id, x])),
    s = new Map(searches.map((x) => [x.id, x]));
  const isolated = c.experimentType === 'C_year_specific' || c.experimentType === 'D_scalability';
  const controls =
    ['B_adaptive', 'pilot', 'custom'].includes(c.experimentType) &&
    cp.epochIndex > c.switchingSchedule[0].endEpoch;
  const copies =
    c.controllers.length * (1 + c.evaluationMatchesPerEpoch * (controls ? 3 : 1)) +
    (c.diagnostic && c.controllers.includes('rule_based') ? c.evaluationMatchesPerEpoch : 0);
  check(
    isolated
      ? !matches.length &&
          battles.length ===
            copies * (c.experimentType === 'D_scalability' ? c.scalabilityArmySizes : c.yearConditions).length
      : matches.length === copies,
    'Missing matches or conditions',
  );
  for (const row of matches) {
    const winners = row.yearBattleIds.map((id, i) => {
      const y = b.get(id!);
      check(y && y.matchId === row.id && y.year === i + 1 && row.yearResults[i] === y.winner, 'Missing Year');
      return y.winner;
    });
    const a = winners.filter((x) => x === 'ai').length,
      h = winners.length - a;
    check(
      row.winner === winners.at(-1) &&
        row.yearResults.length === winners.length &&
        row.complete &&
        row.yearsPlayed === winners.length &&
        row.aiWins === a &&
        row.playerWins === h &&
        row.aiWonMatch === (a === 3) &&
        row.scoreCode === a + '-' + h &&
        Math.max(a, h) === 3 &&
        Math.min(a, h) < 3 &&
        winners.at(-1) === (a === 3 ? 'ai' : 'player'),
      'Invalid score',
    );
  }
  for (const y of battles) {
    check(
      y.aiWon === (y.winner === 'ai') && y.experimentId === record.id && c.controllers.includes(y.controllerId),
    );
    check(
      y.runIndex === cp.runIndex &&
        y.epoch === cp.epochIndex &&
        (isolated ? !y.matchId : m.get(y.matchId!)?.yearBattleIds.includes(y.id)),
      'Orphan Year',
    );
    const meta = CONTROLLER_META[y.controllerId];
    for (const stage of ['ga', 'pso'] as const) {
      const search = s.get(y.id + '/' + stage);
      check(
        Boolean(search) === (y.branchId !== 'frozen' && meta[stage === 'ga' ? 'gaEnabled' : 'psoEnabled']),
        'Missing or unexpected optimizer',
      );
      if (search)
        check(search.used - search.validation === (stage === 'ga' ? y.gaBattlesConsumed : y.psoBattlesConsumed));
    }
    check(
      y.validationBattlesConsumed ===
        (s.get(y.id + '/ga')?.validation ?? 0) + (s.get(y.id + '/pso')?.validation ?? 0),
    );
  }
  for (const x of searches) {
    const y = b.get(x.yearId)!;
    const cap = y.controllerId === 'ga_pso' || c.budget.design === 'equal_component' ? 256 : 512;
    check(
      x.id === x.yearId + '/' + x.stage &&
        x.cap === cap &&
        x.validationCap === 32 &&
        (x.stage !== 'ga' || x.validation === 32),
      'Invalid budget or incomplete GA validation',
    );
  }
  const counts = new Map<string, number>(),
    validation = new Map<string, number>();
  for (const t of trials) {
    const n = (counts.get(t.searchId) ?? 0) + 1;
    check(s.has(t.searchId) && t.id === t.searchId + '/' + n, 'Orphan or missing trial');
    counts.set(t.searchId, n);
    if (t.validation) validation.set(t.searchId, 1 + (validation.get(t.searchId) ?? 0));
  }
  for (const x of searches)
    check(
      b.has(x.yearId) &&
        x.used === counts.get(x.id) &&
        x.used <= x.cap &&
        x.validation === (validation.get(x.id) ?? 0) &&
        x.validation <= 32 &&
        x.used - x.validation <= x.cap - 32,
      'Inconsistent search',
    );
  for (const x of [...p.gaGenerations, ...p.psoIterations]) check(s.has(x.searchId), 'Orphan trace');
}
export const sha = async (data: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data))), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
export async function encode(p: Part) {
  validatePart(p);
  const json = JSON.stringify(p),
    digest = await sha(json);
  const schema = {
    format: 'mnm-checkpoint-2',
    checksum: 'SHA-256',
    digest,
    entries: Object.fromEntries(tables.map((k) => [k, p[k].length])),
    links: [
      'record.id → checkpoint.cursor → matches.id → battles.matchId',
      'battles.id → searches.yearId',
      'searches.id → trials.searchId, gaGenerations.searchId, psoIterations.searchId',
    ],
    units: 'ms, raw ticks, Valor, actual HP. Training counts exclude validation. Search.used includes validation.',
    roles:
      'Primary = complete test adaptive only. Isolated and scalability have no match parent. Each partition contains one checkpoint.',
  };
  const bytes = await new JSZip()
    .file('schema.json', JSON.stringify(schema))
    .file('conditions.json', JSON.stringify({ terms, conditions: [
      ...p.record.config.controllers.map(id => condition(id)),
      ...(p.record.config.diagnostic ? [condition('rule_based', 'diagnostic')] : []),
    ] }, null, 2))
    .file('checkpoint.json', json)
    .generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 1 } });
  return { bytes, digest };
}
export async function decode(bytes: Uint8Array) {
  const z = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const schema = JSON.parse(await z.file('schema.json')!.async('string'));
  const json = await z.file('checkpoint.json')!.async('string');
  check((await sha(json)) === schema.digest, 'Checksum failure');
  const p: Part = JSON.parse(json);
  for (const k of tables) check(p[k].length === schema.entries[k], 'Truncated ' + k);
  validatePart(p);
  return p;
}
export type Head = { id: string; cursor: number; record: ExperimentRecord; digest: string; bytes: number };
export async function journal(name = 'mnm-research-v2') {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('heads');
      r.result.createObjectStore('parts');
    };
    r.onerror = () => reject(r.error);
    r.onsuccess = () => resolve(r.result);
  });
  function read<T>(request: IDBRequest<T>) {
    return new Promise<T>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  const bytes = async (id: string, n: number): Promise<Uint8Array> => {
    const data = await read(db.transaction('parts').objectStore('parts').get([id, n]));
    check(data, 'Missing partition');
    return data;
  };
  const load = async (id: string, n: number) => {
    const p = await decode(await bytes(id, n));
    check(p.record.id === id && p.checkpoint.cursor === n);
    return p;
  };
  // A transaction publishes the cursor and the immutable ZIP together. No localStorage write fallback.
  async function commit(p: Part) {
    const encoded = await encode(p),
      { id } = p.record,
      { cursor } = p.checkpoint;
    const tx = db.transaction(['heads', 'parts'], 'readwrite', { durability: 'strict' });
    const store = tx.objectStore('heads'),
      request = store.get(id);
    return new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error('Stale or conflicting checkpoint'));
      request.onsuccess = () => {
        const head: Head | undefined = request.result;
        if (head?.cursor === cursor && head.digest === encoded.digest) return;
        if (
          (head?.cursor ?? 0) !== cursor - 1 ||
          (head && JSON.stringify(head.record.manifest) !== JSON.stringify(p.record.manifest))
        ) {
          tx.abort();
          return;
        }
        tx.objectStore('parts').add(encoded.bytes, [id, cursor]);
        store.put({ id, cursor, record: p.record, digest: encoded.digest, bytes: encoded.bytes.length }, id);
      };
    });
  }
  return {
    commit,
    bytes,
    load,
    list: (): Promise<Head[]> => read(db.transaction('heads').objectStore('heads').getAll()),
    close: () => db.close(),
  };
}
