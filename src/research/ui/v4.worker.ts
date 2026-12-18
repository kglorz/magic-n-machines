import schedule from '../v4/kit/schedule.csv?raw';
import cases from '../v4/kit/cases.csv?raw';
import lineups from '../v4/kit/lineups.json?raw';
import rules from '../v4/kit/rules.json?raw';
import audit from '../v4/kit/audit.json?raw';
import type { Manifest } from '../v4/design';
import { checkBrowserJournal } from './browserJournal';
import { displayReport } from './conditions';
import { auditKit } from '../v4/kit';
import { advance, checkpoint, type Part } from '../v4/runner';
import { independentCheck, projection, report } from '../v4/report';
import { open, progress, restore, seal, slot, type Envelope } from '../v4/journal';

declare const __RESEARCH_SOURCE__: { revision: string; digest: string };
const kit = auditKit({
  'schedule.csv': schedule,
  'cases.csv': cases,
  'lineups.json': lineups,
  'rules.json': rules,
  'audit.json': audit,
});
export type Status = {
  audit: Awaited<typeof kit>['summary'];
  status: ReturnType<typeof progress>;
  forecast: ReturnType<typeof projection>;
  summary: ReturnType<typeof displayReport>;
  incompatible?: string;
};
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('mnm-v4-development-journal', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('checkpoints');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function work(action: 'inspect' | 'pilot' | 'export') {
  const data = await kit;
  const study = data.pilot({
    ...__RESEARCH_SOURCE__,
    node: 'browser',
    hardware: navigator.userAgent + '/' + navigator.hardwareConcurrency,
    concurrency: 1,
  });
  const db = await database();
  function access<T>(key: string, write?: T) {
    return new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction('checkpoints', write ? 'readwrite' : 'readonly');
      const store = tx.objectStore('checkpoints');
      const request = write ? store.add(write, key) : store.get(key);
      tx.oncomplete = () => resolve(write ?? request.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  try {
    const stored = await access<Envelope<Manifest>>('manifest');
    const m = stored ? await open(stored) : study.m;
    let incompatible: string | undefined;
    try {
      checkBrowserJournal(m, study.m);
    } catch (e) {
      incompatible = String(e);
    }
    if (incompatible && action === 'pilot') throw Error(incompatible);
    if (!stored && action === 'pilot') await access('manifest', await seal(m));
    const parts: Part[] = [];
    let bytes = 0;
    const add = (p: Part) => {
      parts.push(p);
      bytes += new Blob([JSON.stringify(p)]).size;
    };
    // Even an old build can export its original checksummed rows.
    if (incompatible) {
      let parent = stored!.digest;
      for (const cp of m.checkpoints) {
        const entry = await access<Envelope<Part>>(slot(1, cp));
        if (!entry) break;
        add(await open(entry, parent));
        parent = entry.digest;
      }
    }
    // Keep the original manifest as the root of an existing checksum chain.
    const journalStudy = { ...study, m };
    const restored = incompatible
      ? undefined
      : await restore(journalStudy, 1, (k) => access<Envelope<Part>>(k), add);
    function publish() {
      const summary = report(parts, m);
      independentCheck(summary, parts);
      const status: Status = {
        audit: data.summary,
        status: progress(m, parts.length, summary.elapsedMs, bytes),
        summary: displayReport(summary),
        forecast: projection(parts, m, bytes),
        incompatible,
      };
      self.postMessage({ status });
    }
    publish();
    if (action === 'pilot' && restored) {
      let { state, parent } = restored;
      for (const cp of m.checkpoints.slice(restored.completed)) {
        const part = checkpoint(journalStudy, 1, cp, state, (completed, total) =>
          self.postMessage({ live: { cp, completed, total } }),
        );
        const entry = await seal(part, parent);
        await access(slot(1, cp), entry);
        parent = entry.digest;
        state = advance(state, part);
        add(part);
        publish();
      }
    }
    if (action === 'export') {
      const records = await Promise.all(parts.map((p) => access(slot(p.run, p.checkpoint))));
      self.postMessage({
        download: new Blob([JSON.stringify({ manifest: stored, records, summary: displayReport(report(parts, m)) })], {
          type: 'application/json',
        }),
      });
    }
  } finally {
    db.close();
  }
}
self.onmessage = async ({ data }) => {
  try {
    await work(data);
    self.postMessage({ done: true });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
