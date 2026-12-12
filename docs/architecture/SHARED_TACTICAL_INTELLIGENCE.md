# Shared tactical intelligence

The production worker runs one C++ swarm through WebAssembly after GA selects the opposing formation. During GA, both armies use the fixed incumbent for each formation evaluation. The battle resolves both armies through the shared simulator. Tactical application is independent of faction identity, difficulty, and formation search. A side without tactical application uses the fixed combat controller, including its normal abilities.

## Canonical profiles and faction audit

| Class ID | Humanity | Machines | Preferences |
| --- | --- | --- | --- |
| `knight` | Knight | E-403 | Ally protection, engagement, shield timing |
| `barbarian` | Barbarian | rzr | Clusters, proximity, Cleave timing, assistance |
| `assassin` | Assassin | .exe | Execution, backline targets, Shadow Slash timing, assistance |
| `archer` | Archer | ==> | Effective damage, spacing, Barrage timing, assistance |
| `mage` | Mage | Z4P | Splash, spacing, freeze timing, assistance |

Unit initialization derives stats and tier scaling from canonical class IDs. Abilities, cast durations, synergy, movement, collision, resource gains, and victory and Sudden Death rules are shared. Display names, resource labels, projectile styling, and reflection visuals can differ. The faction-label parity test runs each tier through the headless simulator. The board and its stable simulation order can still produce placement and side effects. Each pair plays the candidate once on each side against a fixed reference with the same seed.

## Search and validation

1. The swarm starts from the incumbent, the fixed profile when distinct, perturbations, and a relevant validated alternative when available. Class vectors use their existing parameter bounds and preserve inactive class weights. The swarm uses the reusable ring update kernel. When two or more potential helpers in either army have assistance preferences above 0.6 for the same ranged ally, the search limits those competing preferences to 0.6 or the incumbent value, whichever is higher. This constraint is shared across both armies. The controller still evaluates utility and existing coverage at each decision.
2. Screening uses the current matchup and fixed seeds. The swarm advances using personal and neighborhood bests. If there is room after an updated round, best positions are rescored on a wider panel before subsequent comparisons. The search reserves a validation panel and sizes the initial swarm to leave room for a full ring update, checking throughput again after two particles. Progress starts with the first scored update. Initialization, cached scores, rescoring and restarts do not count as evaluated particle updates. Two stagnant rounds allow one restart of the weakest particle within half a coordinate of the leader if a full round still fits. The best position and shortlist survive.
3. Candidate and incumbent face the same fixed reference profiles, with the candidate assigned alternately to each side. The incumbent and the fixed default serve as references, with duplicates removed. The search ranks wins before mean combat fitness and uses the existing HP, strongest survivor, and unit-count margins.
4. Match validation uses a separate seed stream and adds a relevant past scenario when available. It requires a completed updated swarm, retained wins on both sides, and at least 0.01 mean fitness gain. Without a fully scored update round, the search retains its incumbent. For tied wins with a positive fitness difference, a spare paired evaluation checks exchanged deployments on an independent seed. Both profiles must finish that extension before a decision. Each attempt records the stage, outcome, reason, sample count and gain when available.
5. Persistent validation uses independent seeds and a wider mix of current, historical, or diverse synthetic situations. The defaults require eight battle results, 0.02 mean fitness gain, and limits on regressions by side and matchup. The stricter gain helps screen out marginal improvements from the smaller match panel. The thresholds are configurable. The experiment holdout partition is reserved for benchmark evaluation.

The live shared search has up to 1.5 s on Easy, 2 s on Normal, and 4 s on Hard with both armies using the profile. Single-army application uses the corresponding smaller budget. Where available, broader validation has the previous additional 850 ms allowance. Epoch progression does not change the size of the tactical swarm. The worker checks evaluation limits between battles, and the browser can terminate it immediately.

## Persistence and research

The memory format records its own version and the combat, battlefield, and tactical policy versions. It stores a general-purpose incumbent, its validation and age, and up to four alternatives. Each army contributes 12 numbers. Five class shares accompany mean deployment depth, lane separation, speed, tier-adjusted HP, range, attack rate times damage against average opposing defense, and army size. Distance compares direct and exchanged army assignments and takes the smaller total. Class shares have twice the weight of each normalized attribute. Old seven-value alternatives still use the original pooled distance. When a challenger wins its battle comparison but fails broader promotion, remaining budget can fund eight fresh candidate trials on the current and mirrored formations, paired against the incumbent. A successful specialist can enter the alternatives without changing the general revision.

The archive deduplicates profiles and ranks them by measured fitness and win gains, sample confidence, prior use, similarity to the current battle and diversity among the retained contexts. A matching alternative seeds the swarm immediately after the incumbent. Usage increases only after an actual evaluation. A gap between encounters does not expire a specialist. After two Epochs without review, the general profile can face a fresh comparison against the default active parameters. Updates preserve every absent class, including during legacy migration.

A cancelled search restores the original memory. A completed Year commits validated memory. Year and Epoch retries restore prior memory. Replays retain the actual profile applied to each side.

Compatible legacy saves queue each side's profile separately for paired validation. The strongest validated challenger can replace the fixed incumbent. Incomplete migration stays queued. Invalid or incompatible values use the fixed profile. Save keys and unrelated campaign progress use the existing format. Historical learning, evaluation limits, seed and tactical application are independent options. The [negative control and GA-only experiment](../research/FRAMEWORK_EVALUATION.md) both use basic control without running PSO.

## Native and WebAssembly status

The TypeScript reference runs the same seeded search in tests. The campaign worker loads the native module through the [browser framework](../development/WINDOWS_WASM.md). See [PSO measurements](../research/PSO_EFFICACY.md) for the paired experiments and their limits.

## Historical comparison

The earlier comparison below predates removal of the faction-specific optimizer. The [benchmark archive](../research/PSO_HISTORY.md) records the last comparison before cleanup and the Git commit that can reproduce it.

Six training workloads used identical formations and starting weights. The timed runs used a two-second budget per workload. The evaluation-matched run capped each workload at its observed dual-search evaluation count. Both memory conditions used the same cap of 96 battle evaluations per workload, including validation. Each configuration was scored on 72 candidate-perspective battles from a separate holdout partition. Fitness is the simulator's unscaled combat fitness.

| Configuration | Search time | Search battles | Completed updated rounds | Accepted match profiles | Holdout wins | Mean holdout fitness |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Historical dual, timed | 12.11 s | 245 | 0 | 0 | 36 | 0.500 |
| Shared, same wall budget | 11.40 s | 274 | 16 | 2 | 37 | 0.515 |
| Shared, matched evaluation cap | 14.20 s | 243 | 12 | 1 | 37 | 0.516 |
| Shared, memory disabled | 25.94 s | 484 | 23 | 1 | 35 | 0.482 |
| Shared, memory enabled | 22.63 s | 504 | 24 | 0 | 36 | 0.500 |
| Fixed profile | — | 0 | 0 | 0 | 36 | 0.500 |

The timed runs achieved 20.22 and 24.03 simulated battles per second respectively. The evaluation-matched shared run took longer on this host. These six cases show more genuine swarm iterations, with a one-win holdout difference between the timed methods. The memory-enabled series retained its incumbent throughout and provides no evidence of cross-Epoch improvement. Two separate migration trials evaluated both legacy candidates and retained the fixed incumbent. The report includes heap deltas. Browser frame timing and WebAssembly communication overhead were outside the measured workload. The before/after deterministic combat benchmark matched all 16 recorded battle traces.

## Implementation files

- Created `optimization/sharedPso.ts`, `optimization/sharedTacticalMemory.ts`, and `optimization/particleSwarm.ts` under the engine. Added `optimization/sharedPso.test.ts` and `tools/benchmarks/sharedPso.ts`.
- The worker uses `sharedPso.ts` and `particleSwarm.ts`. The historical runner is available from the commit recorded in the benchmark archive.
- Updated `persistence.ts`, `progression.ts`, `useEpochIntelligence.ts`, `types.ts`, `epochValidation.ts`, `intelligencePolicy.ts`, and `intelligenceEvaluation.ts` for shared history, replay data, and the strategic review.
- H.I.M. explanations, Settings, Codex and the benchmark entry points use the shared search and its application settings.
