# Refactor implementation report

## Architecture and source changes

- Split the simulator's path search, unit setup, timing, damage prediction and recording into `src/game/engine/combat/`. The simulator still owns action ordering, status application, delayed retaliation and battle resolution. Its public types and prediction exports remain available to existing callers.
- Extracted GA formation operators and opponent selection, gave PSO its own tactical profile mapping, and moved shared difficulty and formation identity into `src/game/engine/optimization/`. PSO computes the stable portion of its evaluation cache key once per side.
- Moved Year and Epoch record construction, scoring, retry and advancement into `src/game/campaign/progression.ts`. The UI continues to own playback, sounds and navigation. The Battle Report's technical diagnostics now have their own component. The Codex and main-thread optimizer fallback load when called.
- Centralized synergy contributor counts, rank thresholds and bonuses, tier upgrade costs, and Year rewards. Kept rules versions, save keys, asset IDs and approved metadata compatible. Made four sprite dependency cycles explicitly type-only.
- Repaired the stale combat asset suite to exercise current recording and asset APIs. Added campaign transition regressions and repeatable test and benchmark commands. Added architecture, development and maintenance documentation, including the [developer navigation map](../architecture/PROJECT_STRUCTURE.md) and [removal manifest](CLEANUP_REPORT.md).

## Measured results

| Measure | Before | After |
| --- | ---: | ---: |
| Source files under `src` (`.ts`, `.tsx`, `.js`, `.css`) | 171 | 183 |
| Source lines under `src` | 115,703 | 115,376 |
| Simulator lines | 3,459 | 2,659 |
| GameApp lines | 1,844 | 1,646 |
| Source value-import cycles found | 4 | 0 |
| Application entry JavaScript | 1,869.67 kB | 1,671.27 kB |
| Application entry JavaScript, gzip | 601.08 kB | 542.36 kB |
| Main stylesheet | 135.16 kB | 134.53 kB |
| AI worker JavaScript | 102.91 kB | 102.86 kB |
| JavaScript across all published chunks, including the worker | 1,972,585 bytes | 1,975,318 bytes |
| Paired simulator median per battle | 15.65 ms | 15.61 ms |
| Full suite | 204 passed, 1 file-load failure | 210 passed, 0 failed |

Four files were removed, including two generated, byte-identical editor images. The generation guide moved. No package was uninstalled, and one dependency moved from production to development. The [cleanup report](CLEANUP_REPORT.md) records the consolidated rule and module families and the evidence for each removal.

Startup JavaScript fell by 198.40 kB uncompressed and 58.72 kB gzipped, primarily through deferring the 181.96 kB Codex chunk and the optimizer fallbacks. These are entry-chunk figures. The total published download depends on which screens and fallback paths a session uses.

The paired simulator test alternated warmed baseline and final production worker code over five batches per build in one Node process. Timing samples overlap. All 16 fully recorded battles matched the baseline byte-for-byte after JSON serialization. The aggregate SHA-256 was `936711a945352f6bceec04c25b2bac8809f9c7b5463e2b608409c10b0917d7f5`. With a fixed clock, both production workers returned identical GA and PSO payloads over 33 and 129 simulated battles, respectively. A wall-clock PSO sample reached its deadline under load. Vite wall time varies with concurrent activity.

## Verification

| Command or check | Result |
| --- | --- |
| `npm run lint` | TypeScript passed before and after, including the repaired asset test in the final configuration. |
| `npm test` | 210 passed. The baseline failure came from the removed `getUnitAnimationCues` import. Updated the stale branding and replay-cue assertions to the current registry, effect, snapshot and telemetry contracts. |
| `npm run build -- --outDir <temporary directory>` | Production builds generated the app, deferred chunks and worker. Vite reported 6.77 s at baseline, 20.12 s for a build alongside the full test suite, and 3.47 s on the final build after removing temporary verification outputs to recover disk space. The times reflect different system loads. |
| `npm run benchmark:combat -- --compare <baseline report>` and paired production worker comparison | All combat digests and fixed-clock optimizer payloads matched. Wall-clock timing samples are above. |
| Production Edge smoke test | Opened Settings and the deferred Codex, launched an ability demo, observed real GA and PSO worker requests and responses, completed a battle, opened the report, replayed it, replayed from Chronicle and advanced to the next Epoch with three historical records intact. Checked the legacy asset URL and completed a second battle with `Worker` disabled and the fallback chunks loaded. |
| `npm run asset-forge -- prompt tools/asset-forge/examples/knight-hop.json` | Prepared the offline animation prompt with the approved Mage and Knight references. Forge's tests covered provider requests with mocks, processing, validation, approval and browser-library recovery. |
| `npm run asset-forge -- bake <temporary directory>` | Wrote and verified 278 files. Replaced the baker's hand-maintained summary count, which was one higher than the actual output, with the count of files written to the new directory. |
| `npm run asset-forge -- procedural-zip svg <temporary archive>` | Created and opened the complete SVG archive and verified its 577 entries. |
| `npm install --package-lock-only --ignore-scripts --offline --no-audit --no-fund` | Lockfile metadata reflects the production and development dependency declarations. |

Node's restricted Windows account lookup required a process-local shim for the `tsx` commands in this verification environment. The test and benchmark entry points use the normal Node loader.

## Remaining maintenance

Vite still reports a large startup chunk. The remaining size includes procedural drawing and art metadata used by the title and battlefield. Those renderers, the central action-resolution and status sequence, and the broader GameApp navigation and input state remain candidates for smaller follow-up changes with browser and seeded replay coverage. The unused screens with pending edits and the legacy public asset paths remain available. The [cleanup report](CLEANUP_REPORT.md) identifies retained files and asset groups. The asset provider was exercised with offline tests and prompt assembly.
