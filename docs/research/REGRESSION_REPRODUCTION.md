# Reproduce the competitiveness investigation

Use the [Windows WebAssembly setup](../development/WINDOWS_WASM.md). The recorded environment was Node 24.16, Windows 10.0.26300, Intel i5-1155G7 with eight logical cores, MinGW GCC 14.2, Release C++20 and Emscripten. Use a clone containing the historical commits. All output below goes into `build`. The extracts contain the framework and build script only. The checkpoint runner separately unpacks the old engine into a unique temporary directory and removes it on completion.

These are PowerShell commands from the repository root. Ensure `cmake`, `tar`, `c++` and `mingw32-make` are on PATH and activate the Emscripten SDK with an absolute EMSDK path. Run `npm.cmd ci` on a new installation. Leave the host idle for timed runs. Count-limited results should reproduce across loads. Timing, memory usage and wall-limited results can vary. The full suite may take tens of minutes.

## Build snapshots

```powershell
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force build | Out-Null
foreach ($rev in '9f4eb4c','6fb11e6','afec7cc') {
  $dest = "build/snapshot-$rev"
  New-Item -ItemType Directory -Force $dest | Out-Null
  git archive -o "$dest/framework.tar" $rev framework scripts/build-framework.mjs
  tar -xf "$dest/framework.tar" -C $dest
  if ($rev -ne '6fb11e6') {
    Push-Location $dest
    try { node scripts/build-framework.mjs } finally { Pop-Location }
  }
}
npm.cmd run build:framework
cmake -S build/snapshot-6fb11e6/framework -B build/reg-old -G "MinGW Makefiles" -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build/reg-old --target mnm_regression --parallel 3
cmake -S framework -B build/reg-new -G "MinGW Makefiles" -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build/reg-new --target mnm_regression --parallel 3
$old = 'build/reg-old/mnm_regression.exe'
$new = 'build/reg-new/mnm_regression.exe'
$pre = 'build/snapshot-9f4eb4c/public/framework'
$uncapped = 'build/snapshot-afec7cc/public/framework'
```

The original release has no regression target. `6fb11e6` adds the native headless runner and audit hooks to the original search. `afec7cc` includes the tactical budget fix and observation retrieval with original sampling weights. The final computational checkpoint is `33a3f4a`. Later commits package the experiments and write the report.

## Historical and native runs

```powershell
$env:MNM_CHECKPOINT_FRAMEWORK = $pre
foreach ($rev in 'a605589','965fe62','live') {
  node --import tsx tools/benchmarks/checkpoints.mjs $rev 30 | Set-Content -Encoding ascii "build/check-$rev.jsonl"
}
Remove-Item Env:MNM_CHECKPOINT_FRAMEWORK
node --import tsx tools/benchmarks/checkpoints.mjs corrected 30 | Set-Content -Encoding ascii build/check-corrected.jsonl
& $old strategy 0 50 96 3 | Set-Content -Encoding ascii build/reg-strategy.jsonl
& $old tactics 50 50 96 4 | Set-Content -Encoding ascii build/reg-tactics.jsonl
& $old learning 0 5 96 5 | Set-Content -Encoding ascii build/reg-learning.jsonl
foreach ($id in 3,13,16,37) {
  & $old counter $id 1 576 1 | Set-Content -Encoding ascii "build/reg-counter-$id.jsonl"
}
& $old confirm 100 50 96 4 | Set-Content -Encoding ascii build/reg-original.jsonl
& $new confirm 50 100 96 4 | Set-Content -Encoding ascii build/reg-confirm.jsonl
& $new recurring 150 50 96 4 | Set-Content -Encoding ascii build/reg-recurring.jsonl
```

The native arguments are suite, first ID, count, GA ceiling and independent workers. One worker executes a fixture sequentially. Deterministic streams depend on ID alone. `learning` remaps the five IDs to five starting archetypes. The tactical cap follows the GA cap except in learning, which uses 128 plus a 640-call review ceiling. `counter` compares 96 against the specified expanded cap. `recurring` measures ordinary observation-only GA and runs a separate archive-only validation probe. Its experimental insertion of validated candidates is excluded from gameplay.

## Campaign runs and packaging

```powershell
foreach ($start in 0,30) {
  $suffix = if ($start -eq 0) { '' } else { '-final' }
  node --import tsx tools/benchmarks/campaignRegression.mjs previous $pre 30 $start | Set-Content -Encoding ascii "build/reg-previous$suffix.jsonl"
  node --import tsx tools/benchmarks/campaignRegression.mjs corrected $uncapped 30 $start | Set-Content -Encoding ascii "build/reg-corrected$suffix.jsonl"
  node --import tsx tools/benchmarks/campaignRegression.mjs corrected public/framework 30 $start | Set-Content -Encoding ascii "build/reg-balanced$suffix.jsonl"
}
node --import tsx tools/benchmarks/campaignRegression.mjs timed public/framework 3 | Set-Content -Encoding ascii build/reg-timed.jsonl
foreach ($id in 60..69) {
  foreach ($arm in 'timed-previous','timed-opening') {
    $base = if ($arm -eq 'timed-previous') { $pre } else { 'public/framework' }
    node --import tsx tools/benchmarks/campaignRegression.mjs $arm $base 1 $id | Set-Content -Encoding ascii "build/reg-$arm-$id.jsonl"
  }
}
foreach ($arm in 'timed-previous','timed-opening') {
  Get-Content "build/reg-$arm-6?.jsonl" | Set-Content -Encoding ascii "build/reg-$arm.jsonl"
}
node --import tsx tools/benchmarks/warmDeployment.mjs 0 20 | Set-Content -Encoding ascii build/reg-warm.jsonl
node tools/benchmarks/regressionReport.mjs build build/regression-report 33a3f4a
```

The previous adapter arm removes only the newly supplied observations and uses pre-correction WASM. The current adapter runs the same legal history through the selected WASM snapshot. A fixed-profile switch scores another board after freezing the tactical profile. IDs 30–59 also rerun PSO on that changed board after commitment. `timed` samples Years 1, 3 and 5. Its later Years are synthetic timing probes without a full preceding Epoch. The two timed opening arms alternate on ten further fixtures. For a revision other than the recorded protocol, update the snapshot mappings in the export script and use a new results directory.

The warm suite starts from a prior validated incumbent, uses no strategic history and independently runs GA for each application policy. The recorded runs were split across four single-worker processes, each with five consecutive IDs. Each process validates its own identical starting profile. The single command above consolidates setup. Both training and final outcomes are deterministic, while elapsed times depend on concurrent load.

## Reading the output

- JSON and CSV each contain 3,857 records. Join by suite and fixture ID. The `fixture` record describes resources and deployments. In sequences the individual row carries the actual human army and seed. A compact deployment token gives class, tier, axial q and r. `arm` separates configurations. Multiple rows reuse a search. Never sum the whole file to estimate optimization cost.
- Each ordinary outcome row reports four wins at most. Fitness and HP margin are means. Survivors, attacks, movement, healing, damage, engagement, ready-idle warnings and ticks are sums over those four trials. Transfer and switch are separate win counts. Checkpoint rows include each outcome. The first campaign seed also records the actual outcome and profile identifiers. Timings use milliseconds.
- `trace` lists one token per complete generation. Slash fields are composition count, formation count, best finalist fitness so far, mean screen fitness, crossed, crossed beating parent, mutated and mutated beating parent. `duplicates` includes composition-limit retries. `panel` gives source number, weight and formation. Sources in order from zero are recent, difficult, diverse, synthetic, predicted and unspecified. `ranking` lists predicted win fraction, predicted fitness, held-out wins and held-out fitness per unique full-panel finalist. Replay checks fail on differing scores.
- For shared search, `advanced` counts complete moved rounds with new evaluations. `stages` records calls/ms for initialization, moved particles, widening, recovery and mirror, in order. Mirrors are included in validation totals. Time for movement updates excludes velocity bookkeeping. Each `attempt` row has a source, stage, reason and paired data when both panels completed. The first two groups are Humanity and Machines, followed by named contexts. Each gives samples, incumbent wins, candidate wins and both mean fitnesses. `laterNetWins` combines the two isolated faction perspectives. In learning, the source suffix indicates the Epoch. Strategic review status numbers 0–3 mean accepted, retained, insufficient and deadline.
- The protocol uses no live UI or per-candidate nested PSO. Existing [study configurations](FRAMEWORK_EVALUATION.md) provide independent foundational, GA-only, PSO-only and combined controls. The [testing guide](../development/TESTING_GUIDE.md) covers the browser, automated tests and time-limited combat comparison. Compare optimizer parity against a freshly recorded current TypeScript reference when the intended policy changes.

```powershell
cmake --build build/reg-new --parallel 3
ctest --test-dir build/reg-new --output-on-failure
node --import tsx tools/benchmarks/searchParity.ts --record | Set-Content -Encoding utf8 build/reg-parity.json
node --import tsx tools/benchmarks/searchParity.ts --compare build/reg-parity.json build/reg-new/mnm_search_probe.exe
node --import tsx tools/benchmarks/combatParity.ts build/reg-new/mnm_combat_probe.exe
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:browser-framework
```
