import { mkdirSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const output = resolve(process.argv[2] ?? 'build/browser-' + Date.now());
mkdirSync(output, { recursive: true });
// Fresh disposable profile. Use only localhost and the isolated diagnostic origin.
import { createServer, preview } from 'vite';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
const profile = mkdtempSync(join(tmpdir(), 'mnm-fix-check-'));
const dist = process.argv[3];
const server = dist
  ? await preview({ build: { outDir: resolve(dist) }, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
  : await createServer({
      server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, allowedHosts: ['127.0.0.1'] },
      cacheDir: join(profile, 'vite'),
      optimizeDeps: { entries: ['index.html'] },
      logLevel: 'error',
    });
if (!dist) await server.listen();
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
    // Chromium briefly has no default JS context during navigation.
    const v = await Promise.resolve()
      .then(fn)
      .catch((error) => {
        if (!/Cannot find default execution context/.test(error.message)) throw error;
      });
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

  async function command(method, params) {
    const id = ++i;
    return new Promise((resolve, reject) => {
      sock.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.id === id) m.error ? reject(Error(m.error.message)) : resolve(m.result);
      };
      sock.send(JSON.stringify({ id, method, params }));
    });
  }
  const click = async (label) => {
    await wait(() =>
      evaluate(
        `[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.innerText.trim().startsWith('${label}'))`,
      ),
    );
    await evaluate(
      `[...document.querySelectorAll('button')].find(b=>!b.disabled&&b.innerText.trim().startsWith('${label}')).click()`,
    );
    await delay(90);
  };
  const see = (label) => wait(() => evaluate('document.body?.innerText.includes(' + JSON.stringify(label) + ')'));
  const set = async (index, value) => {
    await evaluate(
      `(()=>{const field=document.querySelectorAll('input[type=number]')[${index}];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'${value}');field.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    );
    await delay(120);
  };
  await command('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
  await click('Designer');
  await see('02. Primary groups');
  assert.equal(await evaluate(`document.querySelectorAll('[role="group"][aria-label="Primary groups"] button[aria-pressed]').length`), 4);
  await click('Draft 4 study');
  await see('720 legal Years');
  await see('155,648 planned matches');
  const groupRows = (name) => evaluate(
    `[...document.querySelectorAll('table[aria-label="${name}"] tbody th')].map(th => th.textContent.trim()[0]).join('')`,
  );
  assert.equal(await groupRows('Primary groups'), 'RGPH');
  assert.equal(await groupRows('Supplementary tests'), 'D');
  assert(await evaluate("!document.body.innerText.includes('WTC') && document.body.innerText.includes('PSO tactics')"));
  await evaluate("document.querySelector('details > summary').click()");
  await see('Fixed army + default weights');
  await click('Equal component');
  await see('171,648 planned matches');
  await see('GA + default weights');
  assert.equal(await groupRows('Primary groups'), 'RGPH');
  assert.equal(await groupRows('Supplementary tests'), 'DF');
  await click('Equal total');
  assert.equal(await groupRows('Supplementary tests'), 'D');
  await see('Official collection blocked');
  await click('Start excluded pilot');
  await see('awaiting commit');
  await click('Stop and reload saved work');
  await see('0 / 2 checkpoints committed');
  await command('Page.reload', {});
  await delay(700);
  await see('Experiment Designer');
  await click('Draft 4 study');
  await see('720 legal Years');
  await see('0 / 2 checkpoints committed');
  assert(await evaluate("[...document.querySelectorAll('button')].some(b=>b.disabled&&b.innerText.includes('Export committed data'))"));
  console.log('Draft 4 preflight, worker stop and reload passed');
  await click('Back to v3');
  await click('Designer');
  if (process.env.MNM_LIVE_PILOT === '1') {
    await verifyLivePilot();
  } else {
    await verifyStorage();
  }
  async function verifyLivePilot() {
    await click('Launch Experiment');
    await see('0 / 24 (');
    await see('GA search');
    const sample = async () => evaluate("document.querySelector('main').innerText");
    const before = await sample();
    console.log(before);
    await delay(900);
    const during = await sample();
    console.log(during);
    const count = (text) => Number(text.match(/Total Sims\s+([\d,]+)/)[1].replaceAll(',', ''));
    assert(count(before) > 0 && count(during) > count(before));
    assert(during.includes('0 / 24 (') && during.includes('/ 20 matches complete'));
    await click('Pause');
    await see('paused');
    const paused = await sample();
    await delay(800);
    assert.equal(await sample(), paused);
    await click('Resume');
    let saved = false;
    for (let j = 0; j < 900; j++) {
      const page = await sample();
      if (page.includes('Status: error')) throw Error(page);
      if (page.includes('1 / 24 (')) {
        saved = true;
        break;
      }
      if (j % 30 === 0) console.log(page);
      await delay(1000);
    }
    assert(saved);
    await click('Stop at last');
    await see('stopped');
    console.log(await sample());
    await click('Export Data');
    await click('Download ZIP');
    const file = await wait(() => readdirSync(output).find((x) => x.endsWith('.zip')));
    console.log('Pilot checkpoint saved', file);
  }
  async function verifyStorage() {
    await set(0, 1);
    await set(1, 3);
    await click('GA only');
    await click('PSO only');
    await click('GA–PSO');
    await click('Launch Experiment');
    await click('Pause');
    await see('paused');
    await click('Resume');
    await see('1 / 3 (');
    await click('Stop at last');
    await see('stopped');
    console.log('configured, paused, resumed, stopped after commit');
    await command('Page.reload', {});
    await delay(700);
    await see('Experiment Designer');
    await click('Run History');
    await click('Restore checkpoint');
    await see('completed');
    await click('Export Data');
    await click('Download ZIP');
    const file = await wait(() => readdirSync(output).find((x) => x.endsWith('.zip')));
    console.log('reloaded, restored, completed, downloaded', file);
    await click('Load partition');
    await see('Primary held-out rates');
    console.log(await evaluate("document.querySelector('main').innerText.slice(0,520)"));
    await click('Run History');
    await click('Analyze saved matches');
    await see('Match cohort through checkpoint 3');
    console.log('loaded all saved matches');
    await click('Formations');
    await see('Deployment diversity');
    assert(await evaluate("document.querySelectorAll('main tbody tr').length>0"));
    await click('Designer');
    // After reload the designer holds a fresh pilot, independent of the restored archive.
    await click('Rule-based');
    await click('GA only');
    await click('PSO only');
    await click('GA–PSO');
    await see('Select at least one AI controller');
    await click('Runner Console');
    await click('Start Run');
    await see('Select at least one AI controller');
    await command('Page.reload', {});
    await delay(700);
    await see('Experiment Designer');
    await click('Export Data');
    await click('Download failure JSON');
    const failure = await wait(() => readdirSync(output).find((x) => x.endsWith('.json')));
    const failed = JSON.parse(readFileSync(join(output, failure), 'utf8'));
    assert.equal(failed.lastCommitted, 0);
    assert.match(failed.error, /Select at least one/);
    console.log('invalid launch blocked and failure exported after reload');
    if (!dist) {
      const rows = await evaluate(`(async()=>{
   const {journal}=await import('/src/research/core/storage.ts')
   const j=await journal(),h=(await j.list())[0]
   const p=await j.load(h.id,1)
   const t=await journal('test-interruption')
   await t.commit(p);await t.commit(p)
   try{await t.commit({...p,record:{...p.record,startedAt:0}});return 'conflict accepted'}catch{}
   window.testJournal=t;window.nextPart=await j.load(h.id,2)
   const cfg=(await import('/src/research/core/presets.ts')).createExperimentPreset('custom')
   Object.assign(cfg,{classification:'fixture',epochsPerRun:4,independentRuns:1,evaluationMatchesPerEpoch:32,controllers:['rule_based'],
    switchingSchedule:[{startEpoch:1,endEpoch:4,strategyId:'balanced'}]})
   const d=await journal('test-retention')
   const {ExperimentRunnerController}=await import('/src/research/runner/experimentRunner.ts')
   const r=await new ExperimentRunnerController().run(cfg,[],{commit:d.commit})
   let count=0
   for(let n=1;n<=4;n++)count+=(await d.load(cfg.id,n)).battles.length
   return {count,expected:r.record.stats.completedYearBattles}
 })()`);
      assert(rows.count > 400 && rows.count === rows.expected);
      console.log('retained', rows);
      await command('Storage.overrideQuotaForOrigin', { origin: new URL(url).origin, quotaSize: 1024 });
      await delay(40000);
      console.log('quota', await command('Storage.getUsageAndQuota', { origin: new URL(url).origin }));
      const outcome = await evaluate(`(async()=>{
 // Apply pressure inside the same transaction to exceed Chromium's small-write grant.
 const add=IDBObjectStore.prototype.add
 IDBObjectStore.prototype.add=function(...args){
  if(this.name==='parts'){
   const pressure=new Uint8Array(32*1024*1024)
   for(let i=0;i<pressure.length;i+=65536)crypto.getRandomValues(pressure.subarray(i,i+65536))
   add.call(this,pressure,'quota-pressure')
  }
  return add.apply(this,args)
 }
 let error;try{await testJournal.commit(nextPart)}catch(e){error=e.name}
 const h=(await testJournal.list())[0];await testJournal.load(h.id,1);return {error,cursor:h.cursor}})()`);
      console.log('quota test', outcome);
      assert.equal(outcome.cursor, 1);
      assert.equal(outcome.error, 'QuotaExceededError');
    }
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
