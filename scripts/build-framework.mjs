import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';

const windows = process.platform === 'win32';
const requireWasm = process.argv.includes('--require-wasm');
const localTools = resolve('build/framework-tools');
const localSdk = join(localTools, 'emsdk');
const sdk = process.env.EMSDK ?? (existsSync(localSdk) ? localSdk : undefined);
const toolchain = sdk && join(sdk, 'upstream/emscripten/cmake/Modules/Platform/Emscripten.cmake');
if (!toolchain || !existsSync(toolchain)) {
  if (requireWasm) {
    throw new Error('Magic & Machines requires an active Emscripten SDK. Run emsdk_env before npm run dev or npm run build.');
  }
  console.log('[build-framework] Emscripten SDK not found — using TypeScript computation engine fallback.');
  process.exit(0);
}

const env = { ...process.env, EMSDK: sdk };
const localCmake = join(localTools, 'cmake-3.31.12-windows-x86_64/bin/cmake.exe');
const cmake = process.env.MNM_CMAKE ?? (windows && existsSync(localCmake) ? localCmake : 'cmake');
const cmakeProbe = spawnSync(cmake, ['--version'], { env, stdio: 'ignore' });
if (cmakeProbe.error || cmakeProbe.status !== 0) {
  if (requireWasm) {
    throw new Error('CMake is required to build the WebAssembly computational framework.');
  }
  console.log('[build-framework] CMake not found — using TypeScript computation engine fallback.');
  process.exit(0);
}
const emscripten = join(sdk, 'upstream/emscripten');
env.PATH = [emscripten, env.PATH].join(delimiter);
if (!env.EM_CONFIG && existsSync(join(sdk, '.emscripten'))) env.EM_CONFIG = join(sdk, '.emscripten');
if (windows && !env.EMSDK_PYTHON && existsSync(join(sdk, 'python/3.13.3_64bit/python.exe'))) {
  env.EMSDK_PYTHON = join(sdk, 'python/3.13.3_64bit/python.exe');
}

const generator = process.env.MNM_CMAKE_GENERATOR ?? (windows ? 'MinGW Makefiles' : 'Unix Makefiles');
function run(args) {
  const result = spawnSync(cmake, args, { env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`CMake failed with status ${result.status}`);
}

const study = process.argv.includes('--study');
for (const mode of study ? ['single'] : ['single', 'threads']) {
  const output = resolve('build/framework', `browser-${mode}`);
  run(['-S', 'framework', '-B', output, '-G', generator, `-DCMAKE_TOOLCHAIN_FILE=${toolchain}`,
    '-DCMAKE_BUILD_TYPE=Release', '-DBUILD_TESTING=OFF', `-DMNM_BROWSER_THREADS=${mode === 'threads' ? 'ON' : 'OFF'}`]);
  run(['--build', output, '--target', study ? 'mnm_study' : 'mnm_browser', '--parallel', process.env.MNM_BUILD_JOBS ?? '4']);
  if (study) continue;
  const published = resolve('public/framework', mode);
  await mkdir(published, { recursive: true });
  const files = await readdir(output);
  if (!files.includes('mnm_browser.mjs') || !files.includes('mnm_browser.wasm')) {
    throw new Error(`Emscripten did not emit browser assets for ${mode}`);
  }
  for (const file of files.filter(name => /^mnm_browser(?:[.-].*)?\.(?:mjs|js|wasm)$/.test(name))) {
    await copyFile(join(output, file), join(published, file));
  }
}
