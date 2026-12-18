import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
export function researchSource() {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const h = createHash('sha256'),
    runtime = createHash('sha256');
  const files = ['vite.config.ts', 'package-lock.json', 'scripts/research-source.mjs'];
  for (const dir of ['src/research', 'src/game/engine']) {
    for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true }))
      if (entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name))
        files.push((entry.parentPath + '/' + entry.name).replaceAll('\\', '/'));
  }
  for (const file of files.sort()) {
    const data = readFileSync(file);
    h.update(file + '\0')
      .update(data)
      .update('\0');
    if (
      !file.includes('.test.') &&
      !file.includes('/ui/') &&
      !file.includes('/research/v4/') &&
      !file.endsWith('/stats.ts') &&
      !file.endsWith('/validationSuite.ts')
    )
      runtime
        .update(file + '\0')
        .update(data)
        .update('\0');
  }
  // The pilot transition pins the new runtime digest, so include it only in the full tree digest.
  const transition = 'src/research/runner/pilotTransition.json';
  h.update(transition + '\0').update(readFileSync(transition)).update('\0');
  let revision = 'unversioned';
  try {
    revision = git('rev-parse', 'HEAD');
  } catch {
    /* A source archive may lack git metadata. */
  }
  return { revision, digest: h.digest('hex'), runtime: runtime.digest('hex') };
}
