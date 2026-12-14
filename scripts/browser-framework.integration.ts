import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

import { deploymentHex } from '../src/game/engine/hex';
import { createInitialCampaignState, getDefaultSettings } from '../src/game/engine/persistence';

const audioTest = process.argv.includes('--audio');
const edge = process.env.MNM_BROWSER ?? (process.platform === 'win32'
  ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : 'chromium');
const profileRoot = resolve('build/framework/browser-test-profiles');
mkdirSync(profileRoot, { recursive: true });
const profile = mkdtempSync(join(profileRoot, 'run-'));
const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'];
const browser = spawn(edge, args, { stdio: 'ignore', windowsHide: true });
let browserFailure: Error | undefined;
browser.on('error', error => { browserFailure = error; });

type Call = (method: string, params?: object) => Promise<any>;
const servers: ReturnType<typeof createServer>[] = [];
const mine = new Set<WebSocket>();

async function eventually<T>(work: () => Promise<T | undefined | false>, description: string, ms = 40_000): Promise<T> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (browserFailure) throw browserFailure;
    const value = await work();
    if (value !== undefined && value !== false) return value;
    await pause(100);
  }
  throw new Error(`Timed out awaiting ${description}`);
}

async function page() {
  const target = await eventually(async () => {
    try {
      const [port] = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split(/\r?\n/);
      const origin = `http://127.0.0.1:${port}`;
      const response = await fetch(`${origin}/json/new?about:blank`, { method: 'PUT' });
      return response.ok ? await response.json() : undefined;
    } catch {
      return undefined;
    }
  }, 'Chromium DevTools');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  mine.add(socket);
  const requests = new Map<number, { resolve: (result: any) => void; reject: (error: Error) => void }>();
  const exceptions: string[] = [];
  const failures: string[] = [];
  const requestsById = new Map<string, string>();
  socket.onmessage = ({ data }) => {
    const payload = JSON.parse(data);
    if (payload.method === 'Runtime.exceptionThrown') {
      const detail = payload.params.exceptionDetails;
      exceptions.push(detail.exception?.description ?? detail.text);
    }
    if (payload.method === 'Network.requestWillBeSent') {
      requestsById.set(payload.params.requestId, payload.params.request.url);
    }
    if (payload.method === 'Network.loadingFailed' || payload.method === 'Network.responseReceived' && payload.params.response.status >= 400) {
      failures.push(`${requestsById.get(payload.params.requestId)} ${payload.params.errorText ?? payload.params.response.status}`);
    }
    if (payload.method === 'Runtime.consoleAPICalled' && payload.params.type === 'error') {
      failures.push(payload.params.args.map((arg: { value?: string; description?: string }) => arg.value ?? arg.description).join(' '));
    }
    const request = requests.get(payload.id);
    if (!request) return;
    requests.delete(payload.id);
    if (payload.error) request.reject(new Error(payload.error.message));
    else request.resolve(payload.result);
  };
  await new Promise<void>((done, fail) => {
    socket.onopen = () => done();
    socket.onerror = () => fail(new Error('Chromium DevTools connection failed'));
  });
  let sequence = 0;
  const call: Call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    requests.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async <T>(expression: string): Promise<T> => {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: audioTest });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Network.enable');
  await call('Network.setCacheDisabled', { cacheDisabled: true });
  await call('Network.setBlockedURLs', { urls: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'] });
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  return { call, evaluate, exceptions, failures };
}

const mime = { '.wav': 'audio/wav', '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ttf': 'font/ttf' };
async function serve(isolated: boolean, broken = false) {
  const root = resolve('dist');
  assert.ok(existsSync(join(root, 'framework/single/mnm_browser.wasm')), 'Run npm run build first.');
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (isolated) {
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
      res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    }
    if (broken && path.endsWith('.wasm')) {
      res.writeHead(503).end('deliberately unavailable');
      return;
    }
    const candidate = resolve(root, decodeURIComponent(path.slice(1)));
    if (candidate !== root && !candidate.startsWith(root + sep)) {
      res.writeHead(404).end();
      return;
    }
    const file = existsSync(candidate) && statSync(candidate).isFile() ? candidate : join(root, 'index.html');
    const suffix = file.slice(file.lastIndexOf('.')) as keyof typeof mime;
    res.writeHead(200, { 'Content-Type': mime[suffix] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  servers.push(server);
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return `http://127.0.0.1:${address.port}`;
}

const campaign = createInitialCampaignState(true, 'magic', 1);
campaign.playerFormation = (['knight', 'archer', 'mage'] as const).map((classId, i) => ({
  id: `browser-player-${i}`, classId, tier: 1, ...deploymentHex('player', i, i + 2),
}));
campaign.battleSeed = 3019;
const slots = { 1: { slotId: 1, magic: campaign, machine: null, prologueWatched: true,
  lastPlayedAt: 1, lastPlayedFaction: 'magic' } };
const settings = { ...getDefaultSettings(), difficulty: 'easy', soundEnabled: false };

async function gameplay(origin: string, expectedMode: 'single' | 'threads', testBundledWorker = false) {
  const tab = await page();
  await tab.call('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    localStorage.setItem('epoch_campaign_slots_v1', ${JSON.stringify(JSON.stringify(slots))});
    localStorage.setItem('epoch_campaign_save_v1', ${JSON.stringify(JSON.stringify(campaign))});
    localStorage.setItem('epoch_settings_v1', ${JSON.stringify(JSON.stringify(settings))});
  })()` });
  if (audioTest) await tab.call('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const names = new WeakMap();
    window.started = [];
    window.decoded = [];
    const bytes = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function(...args) {
      const result = await bytes.apply(this, args);
      names.set(result, this.url.split('/').pop());
      return result;
    };
    const decode = AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData = async function(data, ...args) {
      const result = await decode.call(this, data, ...args);
      names.set(result, names.get(data));
      window.decoded.push(names.get(data));
      return result;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      start.apply(this, args);
      window.started.push([names.get(this.buffer), this.loop, this.context.state]);
    };
  })()` });
  const navigation = await tab.call('Page.navigate', { url: `${origin}/?frameworkDiagnostics=1` });
  assert.equal(navigation.errorText, undefined, JSON.stringify(navigation));
  const click = (text: string) => tab.evaluate<boolean>(`(() => {
    const button = [...document.querySelectorAll('button')].find(b => !b.disabled &&
      (b.getAttribute('aria-label') === ${JSON.stringify(text)} || b.textContent.trim().startsWith(${JSON.stringify(text)})));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  const heard = (name: string) => eventually(() => tab.evaluate<boolean>(
    `window.started.some(([file, loop, state]) => file?.startsWith(${JSON.stringify(name)}) &&
      loop === file.startsWith('music.') && state === 'running')`), name);
  try {
    if (audioTest) {
      await eventually(() => click('Settings'), 'title settings');
      assert.equal(await tab.evaluate('window.decoded.length'), 0);
      await tab.evaluate(`(() => {
        const slider = document.querySelector('[aria-label="Music volume"]');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(slider, 32);
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        [...document.querySelectorAll('label')].find(el => el.textContent.includes('Enable sound')).click();
      })()`);
      await heard('music.menu');
      assert.equal(await tab.evaluate("JSON.parse(localStorage.getItem('epoch_settings_v1')).musicVolume"), .32);
      await eventually(() => click('Close Settings'), 'close audio controls');
    }
    await eventually(() => click('Continue campaign'), 'saved campaign');
    if (audioTest) {
      await heard('music.preparation');
      await eventually(() => tab.evaluate<boolean>("window.decoded.includes('music.combat.wav') && window.decoded.some(f => f.includes('.knight.attack'))"), 'preload');
    }
    await eventually(() => click('Ready for Battle'), 'legal deployment');
    const result = await eventually(async () => {
      const info = await tab.evaluate<Record<string, string> | undefined>(`(() => {
        const app = document.querySelector('[data-framework-state]');
        return app?.dataset.combatBackend ? { ...app.dataset } : undefined;
      })()`);
      return info;
    }, 'campaign GA, PSO, fitness and combat');
    assert.equal(result.frameworkAbi, '1');
    assert.equal(result.frameworkWorkerMode, expectedMode);
    for (const kind of ['ga', 'pso', 'combat', 'fitness']) assert.equal(result[`${kind}Backend`], 'cpp-wasm');
    await eventually(() => tab.evaluate<boolean>(`Boolean(document.querySelector('button[aria-label^="Battle Speed"]'))`),
      'campaign battle playback');
    if (audioTest) {
      await heard('music.combat');
      await heard('battle.wav');
      await heard('humanity.');
      await heard('machines.');
      await heard('music.result');
      await heard('him.wav');
      const played = await tab.evaluate<string[]>('window.started.map(item => item[0])');
      assert.ok(played.some(f => /^(victory|defeat)\.wav$/.test(f)));
      assert.ok(played.some(f => f.endsWith('.attack-1.wav')));
      assert.ok(played.some(f => f.endsWith('.attack-2.wav')));
      assert.ok(played.some(f => f.includes('.impact-')));
      assert.ok(played.some(f => f.includes('.death-')));
      const decoded = await tab.evaluate<string[]>('window.decoded');
      const files = readdirSync(resolve('dist/src/assets/audio/generated'));
      assert.deepEqual(decoded.sort(), files.sort());
      console.log(`Web Audio decoded ${decoded.length} WAVs and started ${played.length} sounds including all four loops.`);
    }
    assert.deepEqual(tab.exceptions, []);
    console.log(`Campaign gameplay used C++ WebAssembly for GA, PSO, fitness and combat (${expectedMode}).`);
    const starts = audioTest ? await tab.evaluate('window.started.length') : 0;
    if (testBundledWorker) await verifyBatch(tab, expectedMode);
    if (audioTest) assert.equal(await tab.evaluate('window.started.length'), starts, 'headless batch emitted sound');
  } catch (error) {
    const details = await tab.evaluate<string>(`JSON.stringify({ url: location.href, title: document.title,
      started: window.started?.slice(-10), content: document.body?.innerText.slice(0, 800), root: document.querySelector('#root')?.outerHTML.slice(0, 600) })`);
    throw new Error(`${String(error)}\n${details}\n${[...tab.exceptions, ...tab.failures].slice(-15).join('\n')}`, { cause: error });
  }
}

async function verifyBatch(tab: Awaited<ReturnType<typeof page>>, expectedMode: 'single' | 'threads') {
  const entry = readdirSync(resolve('dist/assets')).find(file => /^ai\.worker-.*\.js$/.test(file));
  assert.ok(entry, 'The production module-worker bundle is missing.');
  const trial = {
    playerFormation: campaign.playerFormation,
    aiFormation: campaign.playerFormation.map((unit, i) => ({ ...unit, id: `batch-ai-${i}`, ...deploymentHex('ai', i, i + 2) })),
    seed: campaign.battleSeed, recordSnapshots: false, recordLogs: false, recordTelemetry: false,
  };
  const response = await tab.evaluate<{ type: string; message?: string; result: { winner: string; ticks: number }[];
    diagnostics: { mode: string; calls: Record<string, number> } }>(`new Promise((resolve, reject) => {
      const worker = new Worker(${JSON.stringify(`/assets/${entry}`)}, { type: 'module' });
      const timer = setTimeout(() => { worker.terminate(); reject(new Error('Batch worker timed out')); }, 30000);
      worker.onmessage = event => { clearTimeout(timer); worker.terminate(); resolve(event.data); };
      worker.onerror = event => { clearTimeout(timer); worker.terminate(); reject(new Error(event.message)); };
      worker.postMessage({ type: 'BATCH', abi: 1, requestId: 'batch', payload: ${JSON.stringify([trial, trial])} });
    })`);
  assert.equal(response.type, 'BATCH_DONE', response.message);
  assert.equal(response.diagnostics.mode, expectedMode);
  assert.equal(response.diagnostics.calls.combat, 2);
  assert.equal(response.diagnostics.calls.fitness, 2);
  assert.equal(Boolean(response.diagnostics.calls.parallelBatch), expectedMode === 'threads');
  assert.equal(response.result.length, 2);
  assert.ok(response.result[0].ticks > 0);
  assert.equal(response.result[0].winner, response.result[1].winner);
  assert.equal(response.result[0].ticks, response.result[1].ticks);
  console.log(`Bundled worker ran a deterministic two-battle batch (${expectedMode}).`);
}

async function initializationFailure() {
  const tab = await page();
  const origin = await serve(false, true);
  await tab.call('Page.navigate', { url: origin });
  const diagnostic = await eventually(async () => {
    const message = await tab.evaluate<string | undefined>(`document.querySelector('[role="alert"]')?.textContent`);
    return message?.includes('WebAssembly initialization failed') ? message : undefined;
  }, 'explicit initialization error');
  assert.match(diagnostic, /WebAssembly initialization failed/);
  assert.equal(await tab.evaluate(`document.querySelector('[data-framework-state]')?.dataset.frameworkState`), 'failed');
  console.log('The app displayed a WebAssembly initialization error when the binary was unavailable.');
}

try {
  const dev = audioTest ? undefined : process.argv[2];
  await gameplay(await serve(true), 'threads', true);
  if (!audioTest) {
    await gameplay(await serve(false), 'single', true);
    await initializationFailure();
  }
  if (dev) await gameplay(dev, 'threads');
} finally {
  for (const socket of mine) socket.close();
  for (const server of servers) server.close();
  browser.kill();
}
