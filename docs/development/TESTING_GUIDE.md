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

In a browser, exercise the game from a fresh or isolated profile, then separately verify a representative saved campaign. Check title and settings, deployment, GA and PSO worker responses, the battle and replay, the Battle Report and Chronicle, Codex and an ability demonstration. Check both bundled paths and legacy assets when changing build or resolver behavior.
