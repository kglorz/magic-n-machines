# Shared tactical intelligence

The production worker runs one TypeScript swarm after GA selects the opposing formation. During GA, both armies use the fixed incumbent for each formation evaluation. The battle resolves both armies through the shared simulator. Tactical application is independent of faction identity, difficulty, and formation search. A side without tactical application uses the fixed combat controller, including its normal abilities.

## Canonical profiles and faction audit

| Class ID | Humanity | Machines | Preferences |
| --- | --- | --- | --- |
| `knight` | Knight | E-403 | Ally protection, engagement, shield timing |
| `barbarian` | Barbarian | rzr | Clusters, proximity, Cleave timing, assistance |
| `assassin` | Assassin | .exe | Execution, backline targets, Shadow Slash timing, assistance |
| `archer` | Archer | ==> | Effective damage, spacing, Barrage timing, assistance |
| `mage` | Mage | Z4P | Splash, spacing, freeze timing, assistance |

Unit initialization derives stats and tier scaling from canonical class IDs. Abilities, cast durations, synergy, movement, collision, resource gains, and victory and Sudden Death rules are shared. Display names, resource labels, projectile styling, and reflection visuals can differ. The faction-label parity test runs each tier through the headless simulator. The board and its stable simulation order can still produce placement and side effects. The trials assign the candidate to both sides of the same battlefield with the same seed.

## Search and validation

1. The swarm starts from the incumbent, the fixed profile when distinct, perturbations, and a relevant validated alternative when available. Class vectors use their existing parameter bounds and preserve inactive class weights. Both search orchestrations use the same ring update kernel. The dual orchestration provides the historical reference workload.
2. Screening uses the current matchup and fixed seeds. The swarm advances using personal and neighborhood bests. If there is room after an updated round, best positions are rescored on a wider panel before subsequent comparisons. Reports count screening, completed updated rounds, actual particle evaluations, distinct profiles, and cutoffs separately.
3. Candidate and incumbent face the same fixed reference profiles, with the candidate assigned alternately to each side. The incumbent and the fixed default serve as references, with duplicates removed. The search ranks wins before mean combat fitness and uses the existing HP, strongest survivor, and unit-count margins.
4. Match validation uses a separate seed stream and adds a relevant past scenario when available. It requires a completed updated swarm, retained wins on both sides, and at least 0.01 mean fitness gain. An incomplete initial search retains its incumbent.
5. Persistent validation uses independent seeds and a wider mix of current, historical, or diverse synthetic situations. The defaults require eight battle results, 0.02 mean fitness gain, and limits on regressions by side and matchup. The stricter gain helps screen out marginal improvements from the smaller match panel. The thresholds are configurable. The experiment holdout partition is reserved for benchmark evaluation.

The live shared search has up to 1.5 s on Easy, 2 s on Normal, and 4 s on Hard with both armies using the profile. Single-army application uses the corresponding smaller budget. Where available, broader validation has the previous additional 850 ms allowance. Epoch progression does not change the size of the tactical swarm. The worker checks evaluation limits between battles, and the browser can terminate it immediately.

## Persistence and research

The memory format records its own version and the combat, battlefield, and tactical policy versions. It stores a general-purpose incumbent, its validation and age, and up to four alternatives. Alternatives qualify as warm starts on similar class composition, tier investment, and spread. Old and duplicate alternatives retire. The general-purpose profile can be challenged again as its validation ages. A completed Year commits validated memory. Year and Epoch retries restore prior memory. Replays retain the actual profile applied to each side.

Compatible legacy saves queue each side's profile separately for paired validation. The strongest validated challenger can replace the fixed incumbent. Incomplete migration stays queued. Invalid or incompatible values use the fixed profile. Save keys and unrelated campaign progress use the existing format. Historical learning, evaluation limits, seed and tactical application are independent options. The future negative control and GA-only setup can disable search and use fixed controllers.

## Native and WebAssembly status

The production worker remains on the authoritative TypeScript simulation. The native and WebAssembly probes each matched 14,006 reference rows, including the particle update kernel. The parity runner pins historical targeting to rules 11 and profile schema 2. Complete combat tick execution, tactical control, search lifecycle, historical memory, and the worker ABI still need parity before a native cutover. The shared profile and request inputs use canonical classes and platform-independent numeric fields.

## Matched benchmark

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
- Updated `ai.worker.ts`, `aiWorkerClient.ts`, `GameApp.tsx`, and `ga.ts` for the worker pipeline and fixed GA evaluation profile. The original `pso.ts` orchestration remains a historical reference.
- Updated `persistence.ts`, `progression.ts`, `useEpochIntelligence.ts`, `types.ts`, `epochValidation.ts`, `intelligencePolicy.ts`, and `intelligenceEvaluation.ts` for shared history, replay data, and the strategic review.
- Updated H.I.M. explanations, the technical battle report, Settings, and Codex. Updated the combat, balance, intelligence, tactical-controller and native parity entry points. No files were removed.
