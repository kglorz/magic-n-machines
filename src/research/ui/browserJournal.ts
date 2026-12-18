import { compatible, type Manifest } from '../v4/design';
import transition from './browserLabels.json';

// Vite hashes UI files into the browser source ID. Recognize only this audited
// display change. Still require the same revision, hardware, runtime and inputs.
export function checkBrowserJournal(saved: Manifest, current: Manifest) {
  const prior = saved.runtime;
  const next = current.runtime;
  const labelUpdate =
    saved.mode === 'pilot' && saved.excluded &&
    prior.node === 'browser' && next.node === 'browser' &&
    prior.digest === transition.before && next.digest === transition.after;
  compatible(saved, labelUpdate
    ? { ...current, runtime: { ...next, digest: prior.digest } }
    : current);
}
