# Testing guide

```sh
npm run lint
npm test
npm test -- src/game/engine/simulator.archer.test.ts src/game/campaign/progression.test.ts
npm run build
```

`lint` runs TypeScript's no-emit check. `test` discovers colocated test files under `src`, `scripts` and `tools`. Pass paths to run a focused set. The suite covers deterministic combat, legality and economy, optimizer objectives, H.I.M. evidence and history, old saves, Codex scenarios, asset manifests and Asset Forge. The asset test assembles a registry from the checked-in images and metadata, and the production browser checks cover the Vite-supplied asset sources.

## Compare seeded combat

```sh
npm run --silent benchmark:combat > before.json
npm run benchmark:combat -- --compare before.json
```

Keep the benchmark inputs and runtime consistent when comparing revisions. The report hashes the entire result for each of 16 battles, including snapshots, ordered logs, telemetry, survival and Sudden Death. The timed sample uses the optimizer recording flags and reports the median of five batches. The benchmark also records completed GA and PSO outcomes with elapsed time excluded. A wall-clock cutoff is reported separately. The fixed-clock test in `simulator.vanish.test.ts` checks deterministic optimizer output independently of machine load.

The rules-10 profile is available through `npm run benchmark:combat -- --original`. Use it with `--compare` to check the original battle hashes against a report captured before the overhaul.

## Run the balance benchmark

```sh
npm run benchmark:balance -- --suite combat --profiles original,complete
npm run benchmark:balance -- --suite combat --profiles synergy,barbarian,assassin,knight,archer,mage,gameplay,tactics
npm run benchmark:balance -- --suite optimizers --profiles original,opponent-model,ga,pso,complete --optimization-trials 12
```

The default is 100 battles per combat pairing and 136 three-Year openings per optimizer profile, giving each opposing lineup 102 optimizer trials per method. Each pair of combat trials shares a seed, budget, and investment plan, and swaps battlefield sides. Fixtures rotate through all five Years, two legal budget schedules, four deployment patterns, and wide and concentrated upgrades. `--suite mirrors` pairs identical builds with faction control swapped. The optimizer suite holds each side to the same budget, compares static, GA, and GA + PSO on paired seeds, and carries observed Years into subsequent trials. Use `--simulations` and `--optimization-trials` to control the sample counts. Smaller counts are useful for smoke tests.

The optimizer suite uses fixed search sizes for reproducibility. Add `--timed` to measure wall-clock cutoffs or `--full-search` to use campaign-sized searches. Outputs include raw trials and summaries in JSON plus CSV trial data, class matrices, and composition matrices. Use `--output` to select a directory. Trial CSVs retain the game's raw winner and mark exact ties separately. Matrix win rates give each side half a win for a tie. First Super time is blank when a side never casts, and idle time counts normal combat ticks without a voluntary step, basic attack, or Super.

In a browser, exercise the game from a fresh or isolated profile, then separately verify a representative saved campaign. Check title and settings, deployment, GA and PSO worker responses, the battle and replay, the Battle Report and Chronicle, Codex and an ability demonstration. Check both bundled paths and legacy assets when changing build or resolver behavior.
