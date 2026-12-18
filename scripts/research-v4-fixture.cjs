// Process-kill test only. Stand-ins run inside disposable child processes, with
// a unique temporary directory and a fixture-only runtime. No collection data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { gunzipSync } = require('node:zlib');

if (process.env.MNM_KILL_TEST_ROOT) {
  const root = process.env.MNM_KILL_TEST_ROOT;
  const dir = process.argv[4];
  assert(root.startsWith(join(tmpdir(), 'mnm-draft4-fixture-')));
  assert([join(root, 'interrupted'), join(root, 'continuous'), join(root, 'parallel')].includes(dir));
  assert.equal(process.argv[3], '--out');
  // Deliberately incompatible with any non-fixture runtime.
  const os = require('node:os');
  os.platform = () => 'technical-fixture';
  const { syncBuiltinESMExports } = require('node:module');
  if (process.env.MNM_KILL_TEST_INTERRUPT === '1') {
    const flush = fs.fsyncSync;
    let writes = 0;
    fs.fsyncSync = (fd) => {
      flush(fd);
      // Manifest, checkpoint 25, then checkpoint 26 before publication.
      if (++writes === 3) process.kill(process.pid, 'SIGKILL');
    };
  }
  // Run the same instrumentation inside each independent child.
  const processes = require('node:child_process');
  const fork = processes.fork;
  processes.fork = (script, args, options) => {
    assert(script.endsWith('research-v4.ts'));
    return fork(__filename, args, options);
  };
  syncBuiltinESMExports();
  function replace(path, overrides) {
    const id = require.resolve(path);
    const original = require(id);
    require.cache[id].exports = { ...original, ...overrides };
  }
  const { seedFor, fixedArmy } = require('../src/research/core/protocol.ts');
  const { getDefaultPSOProfile } = require('../src/game/engine/classes.ts');
  const { caps } = require('../src/research/v4/design.ts');
  let selected = false;
  replace('../src/game/engine/simulator.ts', {
    runBattleSimulation(input) {
      assert(selected);
      selected = false;
      return { winner: 'ai', durationMs: 123, combatPolicy: { controllers: input.controllers } };
    },
  });
  replace('../src/research/runner/prepare.ts', {
    prepare(request, evidence) {
      assert(!selected);
      selected = true;
      assert.deepEqual(
        Object.keys(request).sort(),
        'branchId controllerId controllers epoch panelGuard runIndex seed settings size state valor year yearId'.split(
          ' ',
        ),
      );
      const { state, epoch, year, yearId, seed } = request;
      const [, budget, , arm, , , branch] = yearId.split('/');
      assert.equal(state.history.length, epoch === 25 || arm === 'D' ? 0 : 3);
      for (const y of state.history) {
        assert.equal(y.epoch, 25);
        assert(
          y.battleId.includes(
            '/' + budget + '/' + request.runIndex + '/' + arm + '/25/observation/updating/',
          ),
        );
      }
      const limits = caps(arm, budget, branch);
      for (const [stage, cap] of Object.entries(limits))
        if (cap) {
          evidence.searches.push({
            stage,
            id: yearId + '/' + stage,
            seed: seedFor(seed, stage),
            cap,
            validationCap: 32,
            used: 0,
            validation: 0,
            cacheHits: 0,
            outcome: {},
            termination: 'insufficient',
          });
        }
      const policy = state.deployed[year] ?? {
        formation: fixedArmy(request.size, request.valor),
        weights: getDefaultPSOProfile(),
      };
      state.history.length = 0; // A match must be free to mutate its own copy.
      return { policy, memory: { fixture: true } };
    },
  });
  const kit = require('../src/research/v4/kit.ts');
  replace('../src/research/v4/kit.ts', {
    async auditKit(files) {
      const data = await kit.auditKit(files);
      return {
        ...data,
        pilot(...args) {
          const study = data.pilot(...args);
          return {
            ...study,
            resolve(...keys) {
              // The replay validator may re-read inputs after the whole checkpoint.
              if (new Error().stack.includes('at play ('))
                assert(selected, 'case resolved before preparation');
              return study.resolve(...keys);
            },
          };
        },
      };
    },
  });
  require('./research-v4.ts');
} else {
  const root = fs.mkdtempSync(join(tmpdir(), 'mnm-draft4-fixture-'));
  const continuous = join(root, 'continuous'),
    parallel = join(root, 'parallel'),
    interrupted = join(root, 'interrupted');
  function run(mode, dir, interrupt = false, reason) {
    const options = dir === parallel && mode === 'pilot' ? ['--jobs', '2', '--runs', '2'] : [];
    const child = spawnSync(
      process.execPath,
      ['--import', 'tsx', __filename, mode, '--out', dir, ...options],
      {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 60000,
        env: { ...process.env, MNM_KILL_TEST_ROOT: root, MNM_KILL_TEST_INTERRUPT: interrupt ? '1' : '0' },
      },
    );
    assert.ifError(child.error);
    if (interrupt || reason) assert.notEqual(child.status, 0);
    else assert.equal(child.status, 0, child.stderr);
    if (reason) assert.match(child.stderr, reason);
  }
  const partition = (dir, cp) => join(dir, 'run-1-checkpoint-' + cp + '.json.gz');
  const read = (dir, cp) =>
    JSON.parse(gunzipSync(fs.readFileSync(partition(dir, cp))), (key, value) =>
      ['digest', 'parent', 'elapsedMs', 'preparationMs', 'trialMs', 'combatMs'].includes(key)
        ? undefined
        : value,
    );
  try {
    run('pilot', continuous);
    run('pilot', parallel);
    run('verify', parallel);
    assert.equal(JSON.parse(fs.readFileSync(join(parallel, 'report.json'))).report.matches, 404);
    for (const cp of [25, 26]) assert.deepEqual(read(continuous, cp), read(parallel, cp));
    run('pilot', interrupted, true);
    assert(fs.existsSync(partition(interrupted, 25)));
    assert(!fs.existsSync(partition(interrupted, 26)));
    assert(fs.readdirSync(interrupted).some((x) => x.endsWith('.partial')));
    const saved = fs.readFileSync(partition(interrupted, 25));
    run('verify', interrupted, false, /Incomplete pilot/);
    run('resume', interrupted);
    assert.deepEqual(saved, fs.readFileSync(partition(interrupted, 25)));
    assert(!fs.readdirSync(interrupted).some((x) => x.endsWith('.partial')));
    for (const cp of [25, 26]) assert.deepEqual(read(continuous, cp), read(interrupted, cp));
    run('verify', interrupted);
    const output = join(interrupted, 'report.json');
    const bytes = fs.readFileSync(output);
    const summary = JSON.parse(bytes).report;
    assert.equal(summary.matches, 202);
    assert.equal(summary.inferenceEnabled, false);
    assert.deepEqual(
      summary.estimates.map((e) => e.main.map((x) => x.n)),
      [
        [8, 8, 8, 8],
        [8, 8, 8, 8],
      ],
    );
    run('resume', interrupted);
    assert.deepEqual(bytes, fs.readFileSync(output));
    fs.writeFileSync(output, '{}');
    run('verify', interrupted, false, /Report differs/);
    fs.unlinkSync(partition(interrupted, 25));
    run('resume', interrupted, false, /Checkpoint gap/);
    fs.writeFileSync(partition(interrupted, 25), fs.readFileSync(partition(interrupted, 26)));
    run('resume', interrupted, false, /checksum/);
    console.log(
      'Draft 4 technical fixture passed matched-run parallelism, process kill, recovery, isolation, verification and corruption checks',
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
