# C++ framework migration

## Repository audit

The starting point is the working rules-11 implementation, including the pending balance and optimizer work. The 16 recorded combat cases produce aggregate SHA-256 `e9c870434d3779e8e4ba5b3941afc8995fd419711ea36faccd39a1af2d6c073d`. The [baseline fixture](../../framework/tests/fixtures/rules-11-combat-reference.json) preserves each case's hash and metrics.

| Responsibility | Current implementation and parity constraints |
| --- | --- |
| Configuration | `classes.ts` merges gameplay presets and computes tier bonuses and synergy eligibility. `casting.ts` defines ability locking and phases. `hex.ts` defines the v5 battlefield and ordered directions. `economy.ts` validates space, Valor, tiers, IDs and deployment. |
| Simulation | `simulator.ts` performs target scoring, moves, attacks, passives, supers, reflection projectiles, frost fields, kill-triggered Vanish and Sudden Death. `combat/` owns unit initialization, BFS, damage prediction, recording and time conversion. `types.ts` defines the full battle state and output contract. |
| Presentation and previews | `GameApp.tsx` builds a battle before displaying it. `battlePlayback.ts` reads ordered log and snapshot data. Training scenarios use the simulator with unit and timing overrides. The targeting preview also calls pure opening-target and barrage helpers. Replays may reuse stored results or regenerate them with saved inputs. |
| Headless evaluation | GA and PSO invoke the same simulation entry point with recording disabled. `fitness.ts` adds bounded HP, strongest survivor and unit-count margins to a win indicator. Search orders candidates by win rate before fitness. Evaluation and policy promotion have separate seed suites and objectives. |
| GA chromosome | An ordered list of placed class/tier/hex genes. `ga.ts` orchestrates initialization, screening, refinement, finalist evaluation, tournament selection and elitism. `formationOperators.ts` implements seeded generation, crossover, mutation and repair. `opponentArchive.ts` builds the sampled opponent portfolio. Canonical formation keys affect caching and duplicate control. Combat initializes its iteration order by sorting instance IDs with `localeCompare`. |
| PSO particle | Three weights per deployed class in sorted class order, with position, velocity and a personal best. `pso.ts` applies an inertia schedule, 1.5 cognitive/social coefficients, ring-neighborhood best and bounded velocity/position. `tacticalProfile.ts` converts the vectors to weights used in combat. Paired holdouts choose live weights and a separate validation suite can nominate persistent challengers. |
| Worker lifecycle | `ai.worker.ts` handles GA, PSO and Epoch validation. `aiWorkerClient.ts` owns one worker per call, terminates on abort and checks request IDs. The campaign rejects stale pipeline and policy results. Browser parallelism would need separate measurement and hosting support. |
| Learning and persistence | `strategy.ts`, `intelligencePolicy.ts`, `epochValidation.ts` and `intelligenceEvaluation.ts` derive observations, archive and policy candidates. `progression.ts` commits completed Epochs and discards retries. `persistence.ts` preserves save versions, older geometry, rules and outcomes. |
| H.I.M. | `explainer.ts` reads optimizer diagnostics and runs counterfactual battles. `narrative/` scores evidence and renders dialogue. Telemetry and optimizer payloads are compatibility contracts. |
| Randomness | `rng.ts` implements Mulberry32 and bounded integer draws. The simulator and search own their streams. Save/setup seed creation and renderer randomness are outside the controlled evaluation stream. |
| Validation and tools | The colocated tests cover combat, optimization, saves, Codex and assets. `tools/benchmarks/combat.ts` hashes full traces, while the balance and intelligence runners exercise paired experimental workloads. `src/engine/` contains presentation assets and drawing helpers. |

### Profile

The V8 CPU profile used the existing combat benchmark, including recording, headless batches and optimizer runs. Across 13,748 samples, grouped self hits included the battle loop (1,953), target scoring (1,430), effective movement speed (838), target selection (778), Mage splash selection (627), movement (551), occupancy construction (536), and BFS (162). These counts include the effects of instrumentation and host load. TypeScript already indexes cells and precomputes ordered neighbors in BFS. Keep that traversal and order in the first port. Profile the C++ targeting and occupancy code before changing storage or batching anything.

## Implementation order

1. Freeze representative full traces and primitive results against the current source. Capture optimization parity with a fixed evaluation budget or clock and keep timed workloads separate.
2. Add the C++20 build and a game-independent arithmetic and RNG layer. Keep domain types and rules separate from application configuration. Run native reference checks for each migrated component.
3. Port board geometry, pathfinding, damage, initialization and combat tick handling. Preserve direction iteration, stable ties, seed consumption, phase ordering and terminal animation tails. Compare headless summaries and ordered live snapshots and events before routing gameplay to C++.
4. Port formation legality and GA operators, then reproduce the staged evaluation and deadline behavior with the native simulator. Port PSO updates, profile mapping and holdout selection. Preserve archive and policy review decisions on fixed budgets before changing the worker.
5. Expose versioned, validated battle and optimizer requests through Emscripten. Retain the worker lifecycle, use worker termination for browser cancellation and compare live and headless output for identical inputs. Verify campaign, replay, Codex and H.I.M. consumers before changing the authoritative engine.
6. Add the native runner with paired baseline, GA, PSO and combined studies, disjoint evaluation suites, and CSV/JSON output. Measure equivalent workloads in TypeScript, native and WebAssembly before tuning or removing reference implementations.

## Implemented framework layout

- `framework/include/mnm/common/` contains deterministic seed utilities.
- `framework/include/mnm/optimization/` contains reusable tournament and particle update kernels. The caller supplies ranking scores, bounds, coefficients and a seeded RNG.
- `framework/include/mnm/domain/` contains board, navigation, combat arithmetic and battle fitness interfaces.
- `framework/include/mnm/magic_machines/` contains rules-10 and rules-11 targeting, Archer barrage geometry, and seeded formation placement, repair, crossover and mutation. The parity runner passes the appropriate class stats, tags, tier costs, deployment boundaries and tactical values from TypeScript.
- `framework/src/` contains native implementations shared by platform builds.
- `framework/tests/` contains native probes and GoogleTest cases.
- `framework/benchmarks/` contains Google Benchmark workloads.
- `tools/benchmarks/frameworkParity.ts` compares the native probes with the TypeScript reference.

## Build and verify

The production browser app still uses the TypeScript simulator and search loops. Normal frontend development uses the existing npm commands. Framework builds use CMake 3.24 or newer, a C++20 compiler and either Ninja or a platform generator. [CMake downloads](https://cmake.org/download/) · [Ninja releases](https://github.com/ninja-build/ninja/releases)

From the repository root on Windows with MinGW GCC on PATH:

```powershell
cmake -S framework -B build/framework/native -G "MinGW Makefiles" -DCMAKE_BUILD_TYPE=Release -DMNM_GOOGLETEST=ON -DMNM_BENCHMARKS=ON -DMNM_FETCH_DEPS=ON
cmake --build build/framework/native --parallel
ctest --test-dir build/framework/native --output-on-failure
node --import tsx tools/benchmarks/frameworkParity.ts build/framework/native/mnm_parity_probe.exe
./build/framework/native/mnm_benchmarks.exe --benchmark_out=build/framework/native/measurements.json --benchmark_out_format=json
npm run benchmark:combat -- --rules-11 --compare framework/tests/fixtures/rules-11-combat-reference.json
```

The `native-debug` and `native-release` presets use Ninja and run from `framework/`. The `native-sanitizers` preset enables address and undefined-behavior checks with a supported native GCC or Clang setup. On Windows, use a supported toolchain with the sanitizer runtimes installed. Omit the two Google targets when only the dependency-free probe is needed. For installed GoogleTest and Google Benchmark packages, use `MNM_FETCH_DEPS=OFF` and provide their locations in `CMAKE_PREFIX_PATH`.

For the WebAssembly parity probe, run these commands from the repository root with the Emscripten environment active. This build was exercised with Emscripten 4.0.16. Use `-G Ninja` with Ninja installed or use the Windows MinGW generator shown below. The probe runs in Node and exercises the same C++ sources as the native build. [Emscripten SDK setup](https://emscripten.org/docs/getting_started/downloads.html)

```powershell
emcmake cmake -S framework -B build/framework/wasm-parity -G "MinGW Makefiles" -DCMAKE_BUILD_TYPE=Release
cmake --build build/framework/wasm-parity --target mnm_parity_probe
node --import tsx tools/benchmarks/frameworkParity.ts build/framework/wasm-parity/mnm_parity_probe.mjs
```

The framework uses unsigned 32-bit wraparound for Mulberry32 and IEEE 754 doubles for fitness and geometry. The compiler settings disable floating-point contraction. Parity checks require exact seed words, draw counts, selected indices and ordered cells. Geometry and numeric scores use a relative tolerance of `1e-12` with an absolute floor of `1e-12`. The fixture covers combat traces from TypeScript and the component checks cover only the implemented C++ surface.

The native GCC and single-threaded WebAssembly probes each matched all 14,006 reference rows. GoogleTest passed seven native tests. The TypeScript suite passed 228 of 229 tests. The portrait check still requires the existing Asset Forge head-icon fixture, which was missing at baseline. TypeScript lint still reports the existing Asset Studio export and method errors. The production frontend bundle built successfully.

## Measurements

| TypeScript run | Headless median | GA | PSO |
| --- | ---: | --- | --- |
| Initial run | 39.51 ms/battle | 43 simulations, four generations, completed | 58 simulations, 12 validation seeds, deadline |
| First comparison | 17.67 ms/battle | Same completed result hash | 129 simulations, 12 validation seeds, completed |
| After extracting the reference search operators | 37.06 ms/battle | Same completed result hash | 74 simulations, 12 validation seeds, deadline |

All three TypeScript runs produced the same 16 full trace hashes. The runs used different host loads. The fixed-clock optimizer regression also passed.

| Native release microbenchmark | Wall time per call | Iterations |
| --- | ---: | ---: |
| Advance around a screen | 1,651 ns | 448,000 |
| Predict a shielded basic attack | 16.6 ns | 44,800,000 |

Google Benchmark 1.9.5 recorded these timings on the Windows host using GCC 14.2.0. A full-engine speedup measurement requires the native combat loop and browser integration.

## Remaining migration

Production cutover depends on porting battle initialization and tick execution, including passives, Supers, deferred projectiles and fields, terminal states, snapshots and ordered telemetry. The search ports still need the full GA evaluation loop and history sampling and the full PSO training, holdout and tactical profile lifecycle. Complete the live worker ABI, campaign/replay/Codex integration, independent native research runner and paired full-engine benchmarks after those ports have parity. Keep the TypeScript reference in place through event-level verification.

The live tactical search now uses a shared class vector and candidate-perspective paired trials. The native particle update kernel is still a component parity target. The native scheduler will also need the shared scenario inputs, budget checks, incumbent comparison and versioned memory contract. [Shared tactical intelligence](SHARED_TACTICAL_INTELLIGENCE.md)

After parity, run paired ablations before changing search behavior. For GA, compare fixed versus adaptive opponent sampling at the same simulation budget. For PSO, measure whether the paired holdout selects tactical profiles that improve performance on unseen formations across more seeds. The existing balance and intelligence suites provide starting partitions for those comparisons.
