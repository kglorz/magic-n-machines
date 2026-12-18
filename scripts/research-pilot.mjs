// Execute the Hub modules in an isolated, temporary browser profile. Only pilot and smoke modes exist.
import { mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const mode = process.argv[2],
  dir = resolve(process.argv[3] || 'build/pilot');
if (!['pilot', 'smoke'].includes(mode)) throw Error('Expected pilot or smoke');
mkdirSync(dir, { recursive: true });
const limit = Number(process.argv[4] ?? 1);
if (!Number.isInteger(limit) || limit < 0 || limit > 24) throw Error('Invalid checkpoint limit');
// Fresh disposable profile. Use only localhost and the isolated diagnostic origin.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
const profile = mkdtempSync(join(tmpdir(), 'mnm-fix-check-'));
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, allowedHosts: ['127.0.0.1'] },
  cacheDir: join(profile, 'vite'),
  logLevel: 'error',
});
await server.listen();
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?mode=research';
const proc = spawn(
  process.env.MNM_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  [
    '--headless',
    '--disable-gpu',
    '--disable-background-networking',
    '--no-first-run',
    '--no-default-browser-check',
    '--user-data-dir=' + profile,
    '--remote-debugging-port=0',
    url,
  ],
  { windowsHide: true, stdio: 'ignore' },
);
let sock;
async function wait(fn) {
  for (let i = 0; i < 200; i++) {
    const v = await fn();
    if (v) return v;
    await delay(200);
  }
  throw Error('timeout');
}
try {
  const port = await wait(() => {
    try {
      return readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim();
    } catch {}
  });
  const tab = await wait(async () =>
    (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find((t) => t.url.startsWith(url)),
  );
  sock = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => (sock.onopen = r));
  let i = 0;
  async function evaluate(expression) {
    const id = ++i;
    return new Promise((resolve, reject) => {
      sock.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.id === id) {
          if (m.result?.exceptionDetails) reject(Error(m.result.exceptionDetails.exception?.description));
          else m.error ? reject(Error(m.error.message)) : resolve(m.result.result.value);
        }
      };
      sock.send(
        JSON.stringify({
          id,
          method: 'Runtime.evaluate',
          params: { expression, awaitPromise: true, returnByValue: true },
        }),
      );
    });
  }
  await wait(() => evaluate("document.body?.innerText.includes('Experiment Designer')"));

  const zip = (n) => join(dir, mode + '-' + n + '.zip');
  let prior = 0;
  while (existsSync(zip(prior + 1))) prior++;
  await evaluate(`(async()=>{
   window.db=await (await import('/src/research/core/storage.ts')).journal();
   window.readPart=(await import('/src/research/core/storage.ts')).decode;
   window.data='';
 })()`);
  for (let i = 1; i <= prior; i++) {
    const encoded = readFileSync(zip(i)).toString('base64');
    for (let j = 0; j < encoded.length; j += 500000)
      await evaluate("void(data+='" + encoded.slice(j, j + 500000) + "')");
    await evaluate(
      `(async()=>{window.prev=await readPart(Uint8Array.from(atob(data),x=>x.charCodeAt(0)));data='';await db.commit(prev)})()`,
    );
  }
  // A zero limit verifies a portable pilot checkpoint without dispatching another battle.
  if (limit === 0) {
    if (!prior || mode !== 'pilot') throw Error('A partial pilot is required');
    console.log(await evaluate(`(async()=>{
      const {ExperimentRunnerController}=await import('/src/research/runner/experimentRunner.ts');
      const runner=new ExperimentRunnerController();
      const p=await db.load(prev.record.id,prev.checkpoint.cursor);
      if(p.record.config.classification!=='pilot')throw Error('Expected a pilot');
      const out=await runner.run(p.record.config,[],{onStats:()=>runner.stop()},p.checkpoint);
      if(out.battles.length||out.record.status!=='stopped')throw Error('Unexpected simulation');
      return {restored:out.checkpoint.cursor,simulations:out.record.stats.totalSimulatedBattles,status:out.record.status}
    })()`));
  }
  for (let n = prior + 1; n <= Math.min(prior + limit, mode === 'pilot' ? 24 : 1); n++) {
    const result = await evaluate('(' + run.toString() + ')("' + mode + '")');
    if (result.cursor !== n || existsSync(zip(n))) throw Error('Unexpected cursor');
    const bytes = Buffer.from(await evaluate('data'), 'base64');
    writeFileSync(zip(n), bytes, { flag: 'wx', flush: true });
    console.log(JSON.stringify({ ...result, bytes: bytes.length }));
  }
} finally {
  if (sock?.readyState === 1) {
    sock.send(JSON.stringify({ id: 999, method: 'Browser.close' }));
    await delay(400);
    sock.close();
  }
  if (proc.exitCode == null) proc.kill();
  await server.close();
}
async function run(mode) {
  const { ExperimentRunnerController } = await import('/src/research/runner/experimentRunner.ts');
  const { createExperimentPreset } = await import('/src/research/core/presets.ts');
  const { rates, deployments } = await import('/src/research/core/stats.ts');
  const c = window.prev?.record.config ?? createExperimentPreset(mode === 'pilot' ? 'pilot' : 'C_year_specific');
  if (mode === 'smoke')
    Object.assign(c, {
      classification: 'fixture',
      yearConditions: [1],
      epochsPerRun: 1,
      independentRuns: 1,
      evaluationMatchesPerEpoch: 1,
      switchingSchedule: [{ startEpoch: 1, endEpoch: 1, strategyId: 'dispersed' }],
    });
  if (c.classification !== (mode === 'pilot' ? 'pilot' : 'fixture')) throw Error('Unexpected archive');
  const runner = new ExperimentRunnerController(),
    start = performance.now();
  const out = await runner.run(
    c,
    [],
    { commit: db.commit, onCheckpoint: () => runner.stop() },
    window.prev?.checkpoint,
  );
  const cursor = out.checkpoint.cursor;
  const p = (window.prev = await db.load(c.id, cursor));
  data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    db.bytes(c.id, cursor)
      .then((b) => reader.readAsDataURL(new Blob([b])))
      .catch(reject);
  });
  return {
    cursor,
    wallMs: performance.now() - start,
    stats: p.record.stats,
    source: p.record.manifest.source,
    matches: p.matches.length,
    years: p.battles.length,
    trials: p.trials.length,
    rates: c.controllers.map((id) => rates(p.matches.filter((m) => m.controllerId === id))),
    deployments: deployments(p.battles),
  };
}
