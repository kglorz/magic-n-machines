import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const files = process.argv.slice(2);
const testFiles = files.length ? files : ['src', 'tools', 'scripts'].flatMap((directory) =>
  readdirSync(resolve(root, directory), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.test\.[cm]?[jt]sx?$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name)),
).sort();

if (!testFiles.length) throw new Error('No tests were discovered.');

const { status, error } = spawnSync(
  process.execPath, ['--import', 'tsx', '--import', './scripts/framework-test-setup.ts', '--test', '--test-concurrency=4', ...testFiles],
  { cwd: root, stdio: 'inherit' },
);
if (error) throw error;
process.exitCode = status ?? 1;
