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

Use `--rules-11` for rules-11 reference traces and `--rules-12` for the permanent Knight guard profile. To verify live determinism after a gameplay change, capture a fresh live report and compare a second live run against it.

Use `--legacy-controller` to check a pre-controller rules-13 trace. The live benchmark uses the advanced controller on both sides.

Use `--dual-pso` to compare the historical optimizer on current rules. The default combat benchmark exercises the shared swarm. Run the paired workload separately from the full suite to reduce host-load variation.

```sh
npm run benchmark:shared-pso
```

The report compares the original dual search with matching wall-clock and battle-evaluation budgets, plus fixed-cap shared searches with historical memory disabled and enabled. It tests generalization on separate scenarios. Heap deltas show process measurements affected by garbage collection.

```sh
node --import tsx tools/benchmarks/tacticalControllers.ts
```

The attribution benchmark runs basic, fixed-advanced, and PSO-selected profiles on the same legal formation and final seeds. It records the common GA search, actual PSO evaluation counts, paired validation seeds, and whether the optimizer retained its incumbent. Only the PSO condition runs a tactical search. These diagnostics use a fixed opponent and fresh history.

The historical Knight frontline fixtures share seeds, formations, stats, and ability rules between the rules-12 and rules-13 legacy controllers. Their snapshot-based ready-idle estimate excludes visible cooldown, crowd-control, and cast restrictions. A Knight holding useful taunt coverage can still count as idle in this estimate.

```sh
node --import tsx tools/benchmarks/knightFrontline.ts --rules-12
node --import tsx tools/benchmarks/knightFrontline.ts
```

## Run the balance benchmark

```sh
npm run benchmark:balance -- --suite combat --profiles original,complete
npm run benchmark:balance -- --suite combat --profiles synergy,barbarian,assassin,knight,archer,mage,gameplay,tactics
npm run benchmark:balance -- --suite optimizers --profiles original,opponent-model,ga,pso,complete --optimization-trials 12
npm run benchmark:balance -- --suite protection --profiles rules-12,complete --simulations 100
```

The default is 100 battles per combat pairing and 136 three-Year openings per optimizer profile, giving each opposing lineup 102 optimizer trials per method. Each pair of combat trials shares a seed, budget, and investment plan, and swaps battlefield sides. Fixtures rotate through all five Years, two legal budget schedules, four deployment patterns, and wide and concentrated upgrades. `--suite mirrors` pairs identical builds with faction control swapped. The optimizer suite holds each side to the same budget, compares static, GA, and GA + PSO on paired seeds, and carries observed Years into subsequent trials. Use `--simulations` and `--optimization-trials` to control the sample counts. Smaller counts are useful for smoke tests.

The optimizer suite uses fixed search sizes for reproducibility. Add `--timed` to measure wall-clock cutoffs or `--full-search` to use campaign-sized searches. Outputs include raw trials and summaries in JSON plus CSV trial data, class matrices, and composition matrices. Use `--output` to select a directory. Trial CSVs retain the game's raw winner and mark exact ties separately. Matrix win rates give each side half a win for a tie. First Super time is blank when a side never casts, and idle time counts normal combat ticks without a voluntary step, basic attack, or Super.

`complete` follows live rules. `rules-11` selects the balance and optimizer profile before Knight guard, starting Mage Mana, and the Tier III ally bubble. `rules-12` retains those balance changes and uses the original Knight guard. The protection suite forces one Tier III Knight in a five-unit screened or Knight–Mage army and invests exactly five Valor on each side. It exports first Mage cast, Mage death before cast, actual ally shielding granted and absorbed, and the first observed ranged shield and ranged death per trial. [Rules 12 measurements](../architecture/BALANCE_RULES_12.md)

In a browser, exercise the game from a fresh or isolated profile, then separately verify a representative saved campaign. Check title and settings, deployment, GA and PSO worker responses, the battle and replay, the Battle Report and Chronicle, Codex and an ability demonstration. Check both bundled paths and legacy assets when changing build or resolver behavior.
