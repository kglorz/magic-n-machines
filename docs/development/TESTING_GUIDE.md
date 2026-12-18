# Testing guide

```sh
npm run lint
npm test
npm test -- src/game/engine/simulator.archer.test.ts src/game/campaign/progression.test.ts
npm run build
```

`lint` runs TypeScript's no-emit check. `test` discovers colocated test files under `src`, `scripts` and `tools`. Pass paths to run a focused set. The suite covers deterministic combat, legality and economy, optimizer objectives, H.I.M. evidence and history, old saves, Codex scenarios, asset manifests and Asset Forge. The asset test assembles a registry from the checked-in images and metadata, and the production browser checks cover the Vite-supplied asset sources.

The portrait integration test compares deployed assets with generated review fixtures. If `tools/asset-forge/workspace/head-icons` is absent, run `node --import tsx scripts/generate-head-icons.ts` first. The script writes to the ignored review workspace.

## Ability-aware tactics

The [PSO implementation report](../research/ABILITY_AWARE_PSO.md) includes PowerShell commands to reproduce the separate ablation, sensitivity and paired GA studies. These scripts write local JSON and leave Hub checkpoints untouched. Run `npm test -- src/game/engine/combat/abilityUtility.test.ts src/game/engine/optimization/sharedPso.test.ts src/research/optimizer.test.ts` for focused coverage.

## Research Hub runner

For the opt-in [Draft 4 study](../research/EXPERIMENT_DRAFT4.md), run `npm run research:v4 -- dry-run` to audit the proposed kit and both match counts. The only executable collection is an excluded two-checkpoint development pilot with mock reserves. Official collection is blocked. Use `npm run research:v4:timing` separately on an idle host for the Year 5 timing check.

Run `npm run test:research` for checkpoint, simulator count and replay tests. Run `npm run test:research-browser` for the isolated browser checks. To exercise the actual Pilot Pipeline Verification preset through its first save in a disposable Edge profile, run this PowerShell block from the repository root. The test writes its own output under `build/`.

```powershell
$env:MNM_LIVE_PILOT = '1'
try { npm run test:research-browser }
finally { Remove-Item Env:MNM_LIVE_PILOT }
```

The **Current checkpoint** bar counts finished matches. The pilot has 20 per checkpoint through checkpoint 6 and 52 after the switch, including the two comparison branches. The Year resets with each new match. Each optimizer reports actual simulations used against its cap and can finish below that cap. Total simulations include GA search, PSO search, validation and Year battles.

The **saved** bar advances only after the browser commits the checkpoint. Pause and stop take effect at a Year boundary. Stopping discards unfinished work. To continue a saved pilot, choose **Run History → Restore checkpoint**. The approximate time left uses completed work after the first save. Controller speed and the switch can change the estimate.

## Game audio

Run `npm run audio-forge -- --check` to reproduce the WAVs in memory. Run `npm run build` then `npm run test:browser-audio` to exercise the Settings controls, decoding and actual Web Audio playback through a campaign battle. See the [Audio Forge guide](AUDIO_FORGE.md) for the registry and listening checks.

## Machine competitiveness regression

The [investigation](../research/AI_REGRESSION.md) covers historical checkpoints, fixed and random controls, shared tactics, capped validation and recurring player openings. Use the [reproduction guide](../research/REGRESSION_REPRODUCTION.md) to build the isolated native and WebAssembly snapshots and export CSV and JSON. The headless target is `mnm_regression`.

## Native framework study

Run from the repository root with the project dependencies, Node 24, CMake 3.24+, a C++20 compiler and the [configured Emscripten SDK](WINDOWS_WASM.md). Use a Release build. The headless target is excluded from the default app build.

```sh
cmake -S framework -B build/native-study -DCMAKE_BUILD_TYPE=Release
cmake --build build/native-study --config Release --target mnm_study --parallel 4
node scripts/build-framework.mjs --study
npm run benchmark:study -- build/native-study/mnm_study build/study-results
```

On Windows with MinGW use `-G "MinGW Makefiles"` when configuring and append `.exe` to the native executable path. Multi-configuration generators put the executable under `Release/`. The runner executes the native matrix, paired memory sequences and one-worker timing comparison, checks native and WebAssembly outputs, then writes `results.csv` and `results.json`. Keep the device idle for speed measurements. The [technical evaluation](../research/FRAMEWORK_EVALUATION.md) explains the configuration, recorded work and limitations.

For one direct native run use `mnm_study matrix 50 918271 4`. Arguments select the suite (`matrix`, `learning` or `speed`), fixture count, root seed and number of independent workers. The runner invokes the Emscripten module factory with the same arguments and one worker. Use the [versioned settings](../../tools/benchmarks/study.v1.json) for comparable runs.

For browser verification run `npm run build` followed by `npm run test:browser-framework`. Set `MNM_BROWSER` to a Chromium executable if the default is unavailable. Both production bundles reject imports of executable TypeScript reference optimizers, combat and fitness modules.

## Compare seeded combat

```sh
npm run --silent benchmark:combat > before.json
npm run benchmark:combat -- --compare before.json
```

Keep the benchmark inputs and runtime consistent when comparing revisions. The report hashes the entire result for each of 16 battles, including snapshots, ordered logs, telemetry, survival and Sudden Death. The timed sample uses the optimizer recording flags and reports the median of five batches. The live benchmark also records GA and shared PSO outcomes with elapsed time excluded. GA calibration can change the search size with machine load, including runs marked completed. The seeded GA and shared PSO regressions check deterministic optimizer output independently of machine load.

For cross-Epoch retention, run `npm test -- src/game/campaign/epochLearning.test.ts` to build the browser framework and exercise a real campaign save and reload. Then run the paired benchmark on the same build.

```sh
node --import tsx tools/benchmarks/epochLearning.ts 3 > epoch-learning.json
```

The argument is the number of paired runs. Progress goes to stderr. [Cross-Epoch learning](../research/EPOCH_LEARNING.md) describes the sequence, caps, score panels and adoption checks.

The rules-10 profile is available through `npm run benchmark:combat -- --original`. Use it with `--compare` to check the original battle hashes against a report captured before the overhaul.

Use `--rules-11` for rules-11 reference traces and `--rules-12` for the permanent Knight guard profile. To verify live determinism after a gameplay change, capture a fresh live report and compare a second live run against it.

Use `--legacy-controller` to check a pre-controller rules-13 trace. The live benchmark uses the advanced controller on both sides.

Historical combat profiles reproduce their combat traces and skip the live tactical search. The [benchmark archive](../research/PSO_HISTORY.md) gives the source commit and results for the removed optimizer. Run timed benchmarks separately from the full suite to reduce host-load variation.

```sh
npm run benchmark:shared-pso
```

The TypeScript reference report compares the timed shared search, fixed-cap runs with and without historical memory, and a fixed-profile holdout control. It tests generalization on separate scenarios. Heap deltas show process measurements affected by garbage collection.

```sh
node --import tsx tools/benchmarks/psoGameplay.ts
cmake -S framework -B build/native-pso -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build/native-pso --config Release --target mnm_pso_benchmark
build/native-pso/mnm_pso_benchmark 100 96 audit
build/native-pso/mnm_pso_benchmark 100 96 random
build/native-pso/mnm_pso_benchmark 100 96 fixed
build/native-pso/mnm_pso_benchmark 100 96 history
build/native-pso/mnm_pso_benchmark 50 20 pso
build/native-pso/mnm_pso_benchmark 100 112 persistent
build/native-pso/mnm_pso_benchmark 50 96 pso 100
node --import tsx tools/benchmarks/psoReport.ts docs/research/pso-unified-before.csv docs/research/pso-unified-after.csv
```

After `npm run build:framework`, the gameplay probe runs the campaign WebAssembly module with Normal budgets, fresh memory and one or two enabled armies. Its optional argument selects a saved module directory containing `single/`. Capture the JSON lines with no other benchmarks running.

The native benchmark emits CSV in fixture order. Arguments set fixture count, battle cap, mode and optional starting index. Use the executable under `Release/` for multi-configuration generators. The audit adds behavior counters for promoted profiles and their paired fixed controls. Persistent mode reports the memory gate and scores the inherited profile. Save CSV output to a file and pass it to the report script to summarize promotion rates and follow-up outcomes. For the experiment design, baselines and limitations see [PSO efficacy](../research/PSO_EFFICACY.md).

```sh
node --import tsx tools/benchmarks/tacticalControllers.ts
```

The attribution benchmark runs basic, fixed-advanced, and PSO-selected profiles on the same legal formation and final seeds. It records the common GA search, actual PSO evaluation counts, paired validation seeds, and whether the optimizer retained its incumbent. Only the PSO condition runs a tactical search. These diagnostics use a fixed opponent and fresh history.

The historical Knight frontline fixtures share seeds, formations, stats, and ability rules between the rules-12 and rules-13 legacy controllers. Their snapshot-based ready-idle estimate excludes visible cooldown, crowd-control, and cast restrictions. A Knight holding useful taunt coverage can still count as idle in this estimate.

```sh
node --import tsx tools/benchmarks/knightFrontline.ts --rules-12
node --import tsx tools/benchmarks/knightFrontline.ts
```

## GA and unified PSO cooperation

```sh
npm test -- src/game/campaign/combinedSearch.test.ts
cmake -S framework -B build/native-cooperation -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build/native-cooperation --config Release --target mnm_cooperation_benchmark
build/native-cooperation/mnm_cooperation_benchmark 100 audit 0 > first.csv
build/native-cooperation/mnm_cooperation_benchmark 100 audit 100 > confirmation.csv
node --import tsx tools/benchmarks/cooperationReport.ts first.csv confirmation.csv
```

Each fixture runs both application settings. The first argument counts fixture IDs and the last sets the starting ID. The optional `audit` mode checks the original GA scores by replaying the finalist panel with unchanged tactics. The benchmark excludes these verification battles and independent scoring runs from search cost. Use UTF-8 or ASCII CSV output. See [the cooperation study](../research/GA_PSO_COOPERATION.md) for the comparison and decision.

## Machine deployment search

```sh
npm run build:framework
node --import tsx tools/benchmarks/gaGameplay.ts
cmake -S framework -B build/native-ga -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build/native-ga --config Release --target mnm_ga_benchmark
build/native-ga/mnm_ga_benchmark 200 120 ga
build/native-ga/mnm_ga_benchmark 200 120 fixed
build/native-ga/mnm_ga_benchmark 200 120 random
build/native-ga/mnm_ga_benchmark 40 120 screen
build/native-ga/mnm_ga_benchmark 20 360 ga
build/native-ga/mnm_ga_benchmark 40 360 ga 80
build/native-ga/mnm_ga_benchmark 20 720 ga 40
```

Run the timed WebAssembly probe on an idle machine. It accepts an optional framework directory containing `single/`. The native executable writes CSV in fixture order. Its arguments are count, battle cap, mode and optional starting ID. Multi-configuration generators put the executable in `Release/`. Class IDs such as `archer` select single-class controls. The `screen` mode independently scores every candidate from the first screen. Those audit battles are excluded from the search. See [GA efficacy](../research/GA_EFFICACY.md) for the comparison and limits.

## Run the balance benchmark

```sh
npm run benchmark:balance -- --suite combat --profiles original,complete
npm run benchmark:balance -- --suite combat --profiles synergy,barbarian,assassin,knight,archer,mage,gameplay,tactics
npm run benchmark:balance -- --suite optimizers --profiles original,opponent-model,ga,complete --optimization-trials 12
npm run benchmark:balance -- --suite protection --profiles rules-12,complete --simulations 100
```

The default is 100 battles per combat pairing and 136 three-Year openings per optimizer profile, giving each opposing lineup 102 optimizer trials per method. Each pair of combat trials shares a seed, budget, and investment plan, and swaps battlefield sides. Fixtures rotate through all five Years, two legal budget schedules, four deployment patterns, and wide and concentrated upgrades. `--suite mirrors` pairs identical builds with faction control swapped. The optimizer suite holds each side to the same budget, compares static, GA, and GA + PSO on paired seeds, and carries observed Years into subsequent trials. Use `--simulations` and `--optimization-trials` to control the sample counts. Smaller counts are useful for smoke tests.

The optimizer suite uses fixed search sizes for reproducibility. Add `--timed` to measure wall-clock cutoffs or `--full-search` to use campaign-sized searches. Outputs include raw trials and summaries in JSON plus CSV trial data, class matrices, and composition matrices. Use `--output` to select a directory. Trial CSVs retain the game's raw winner and mark exact ties separately. Matrix win rates give each side half a win for a tie. First Super time is blank when a side never casts, and idle time counts normal combat ticks without a voluntary step, basic attack, or Super.

`complete` follows live rules. `rules-11` selects the balance and optimizer profile before Knight guard, starting Mage Mana, and the Tier III ally bubble. `rules-12` retains those balance changes and uses the original Knight guard. The protection suite forces one Tier III Knight in a five-unit screened or Knight–Mage army and invests exactly five Valor on each side. It exports first Mage cast, Mage death before cast, actual ally shielding granted and absorbed, and the first observed ranged shield and ranged death per trial. [Rules 12 measurements](../architecture/BALANCE_RULES_12.md)

In a browser, exercise the game from a fresh or isolated profile, then separately verify a representative saved campaign. Check title and settings, deployment, GA and PSO worker responses, the battle and replay, the Battle Report and Chronicle, Codex and an ability demonstration. Check both bundled paths and legacy assets when changing build or resolver behavior.

Run `npm run test:browser-framework` after `npm run build` to verify the real campaign path and initialization diagnostics in Edge. Pass the Vite development URL to include the development server in the same run. [Windows WebAssembly setup](WINDOWS_WASM.md)
