import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';

const baseline = 'b0bdd7f8483bb5ea451d472c78f56675a82f2472';
const project = import.meta.dirname + '/..';
const work = join(project, 'build');
mkdirSync(work, { recursive: true });
const output = mkdtempSync(join(work, 'battlefield-balance-'));
const old = join(output, 'baseline');
mkdirSync(join(old, 'src', 'engine'), { recursive: true });
mkdirSync(join(old, 'scripts'));

const engineFiles = ['classes', 'economy', 'fitness', 'ga', 'hex', 'pso', 'rng', 'simulator', 'types'];
for (const file of engineFiles) {
  const path = `src/engine/${file}.ts`;
  const source = execFileSync('git', ['show', `${baseline}:${path}`], { cwd: project });
  writeFileSync(join(old, path), source);
}
const driver = 'scripts/battlefield-balance.ts';
cpSync(join(project, driver), join(old, driver));

for (const [name, root] of [['old-board', old], ['new-board', project]]) {
  const outDir = join(output, name);
  await build({
    root,
    configFile: false,
    logLevel: 'error',
    build: { ssr: join(root, driver), outDir, target: 'node22' },
  });
  const result = execFileSync(process.execPath, [join(outDir, 'battlefield-balance.js')], {
    cwd: project,
    maxBuffer: 8 * 1024 * 1024,
  });
  writeFileSync(join(output, `${name}.json`), result);
  console.log(`${name}: ${join(output, `${name}.json`)}`);
}
